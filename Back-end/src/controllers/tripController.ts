import { z } from "zod";
import { prisma } from "../lib/prisma";
import { emitToCity, emitToRoute, emitToUser } from "../lib/socket";
import { ensureTrips, requestedDate, tripInclude, tripView } from "../services/tripService";
import { createNotification } from "../services/notificationService";
import { createAuditLog, getRequestAuditData } from "../utils/audit";
import { canChangeTrip, departureAt, localDate } from "../utils/tripDate";
import { syncCapacityForDate } from "../services/capacityService";
import { enrichTrip, suspensionFor } from "../services/operationService";
import { canUseRoute } from "../services/partnershipService";

const selection = z.object({ routeId: z.number().int().positive(), pickupPointId: z.number().int().positive().optional() });
const changeSchema = z.discriminatedUnion("action", [
  z.object({ action: z.enum(["cancel", "cancel-day", "restore"]) }),
  z.object({ action: z.literal("replace"), going: selection, returning: selection }),
  z.object({ action: z.literal("replace-return"), returning: selection }),
]);
const shift = (time: string) => Number(time.slice(0, 2)) >= 18 ? 2 : Number(time.slice(0, 2)) >= 12 ? 1 : 0;

export async function getMyTrips(req, res) {
  try {
    const date = requestedDate(req.query.date);
    await ensureTrips(date);
    const trips = await prisma.tripOccurrence.findMany({ where: { userId: req.user.id, serviceDate: date }, include: tripInclude, orderBy: { departureAt: "asc" } });
    const counts = await prisma.tripOccurrence.groupBy({ by: ["routeId"], where: { serviceDate: date, status: "confirmed", user: { status: "active" }, route: { active: true } }, _count: true });
    return res.json(await Promise.all(trips.map((trip) => enrichTrip({ ...tripView(trip), weeklyGroupId: trip.reservation.weeklyGroupId, currentCount: counts.find((row) => row.routeId === trip.routeId)?._count ?? 0 }))));
  } catch (error) { return res.status(400).json({ error: error instanceof Error ? error.message : "Erro ao carregar viagens" }); }
}

async function validateSelection(tx, input, type: "ida" | "volta", user, date: string, now: Date) {
  const route = await tx.transportRoute.findUnique({ where: { id: input.routeId }, include: { schedule: true, points: { include: { pickupPoint: true } } } });
  if (!route || !route.active || !route.schedule.active || !await canUseRoute(tx, user.cityId, route, date) || route.schedule.type !== type) throw new Error(`Rota de ${type} inválida ou indisponível para sua cidade`);
  if (await suspensionFor(tx, route, date)) throw new Error("A nova viagem está suspensa pela administração");
  const targetRun = await tx.routeRun.findUnique({ where: { routeId_serviceDate: { routeId: route.id, serviceDate: date } } });
  if (targetRun && targetRun.boardingState !== "pending") throw new Error("A nova viagem já iniciou ou encerrou o embarque");
  const departure = departureAt(date, route.schedule.time);
  if (!canChangeTrip(departure, now)) throw new Error("O novo horário também exige pelo menos 1 hora de antecedência");
  const points = route.points.filter((point) => point.pickupPoint.active && point.pickupPoint.type === type && point.pickupPoint.cityId === route.cityId && (type !== "volta" || point.pickupPoint.universityId === route.schedule.universityId));
  if (input.pickupPointId && !points.some((point) => point.pickupPointId === input.pickupPointId)) throw new Error(`Ponto de ${type} não pertence à rota selecionada`);
  if (!input.pickupPointId && points.length > 1) throw new Error(`Selecione o ponto de ${type}`);
  return { route, departure, pickupPointId: input.pickupPointId ?? points[0]?.pickupPointId ?? null };
}

export async function changeTrip(req, res) {
  const id = Number(req.params.id);
  const parsed = changeSchema.safeParse(req.body);
  if (!Number.isInteger(id) || id <= 0 || !parsed.success) return res.status(400).json({ error: "Alteração de viagem inválida" });
  try {
    const action = parsed.data;
    const result = await prisma.$transaction(async (tx) => {
      const now = new Date();
      const source = await tx.tripOccurrence.findUnique({ where: { id }, include: { ...tripInclude, reservation: { include: { schedule: true } } } });
      if (!source || source.userId !== req.user.id) throw new Error("Viagem não encontrada para seu usuário");
      if (source.boarding) throw new Error("Embarque já registrado; esta viagem não pode mais ser alterada");
      const operation = source.routeId && await tx.routeRun.findUnique({ where: { routeId_serviceDate: { routeId: source.routeId, serviceDate: source.serviceDate } } });
      if (operation && operation.boardingState !== "pending") throw new Error("O embarque desta viagem já foi iniciado ou encerrado");
      if (!canChangeTrip(source.departureAt, now)) throw new Error("Alterações permitidas somente até 1 hora antes da saída");
      const previous = [];
      const updated = [];
      let lockedCount = 0;
      if (action.action === "replace-return") {
        if (source.schedule.type !== "volta") throw new Error("Selecione a viagem de volta para alterar somente o retorno");
        if (!["pending", "confirmed"].includes(source.reservation.status) || source.changeReason === "plan_removed") throw new Error("Esta volta foi retirada da grade semanal");
        const replacement = await validateSelection(tx, action.returning, "volta", req.user, source.serviceDate, now);
        if (replacement.route.schedule.universityId !== source.schedule.universityId) throw new Error("Escolha uma volta da mesma universidade");
        const going = await tx.tripOccurrence.findFirst({ where: { userId: req.user.id, serviceDate: source.serviceDate, schedule: { type: "ida" }, ...(source.reservation.weeklyGroupId ? { reservation: { weeklyGroupId: source.reservation.weeklyGroupId } } : {}) }, orderBy: { departureAt: "desc" } });
        if (going && replacement.departure <= going.departureAt) throw new Error("A volta precisa ser posterior à ida do dia");
        const regular = await tx.reservation.findFirst({ where: { userId: req.user.id, dayOfWeek: source.dayOfWeek, routeId: replacement.route.id, status: { in: ["pending", "confirmed"] } }, select: { id: true } });
        previous.push(source);
        updated.push(await tx.tripOccurrence.update({ where: { id: source.id }, data: { scheduleId: replacement.route.scheduleId, routeId: replacement.route.id, pickupPointId: replacement.pickupPointId, departureAt: replacement.departure, status: "confirmed", changedAt: now, changeReason: "return_change", isRegular: Boolean(regular) }, include: tripInclude }));
      } else if (action.action === "replace") {
        const originals = await tx.tripOccurrence.findMany({ where: { userId: req.user.id, serviceDate: source.serviceDate, reservation: { status: { in: ["pending", "confirmed"] } } }, include: { ...tripInclude, reservation: { include: { schedule: true } } } });
        const sameShift = source.reservation.weeklyGroupId ? originals.filter((trip) => trip.reservation.weeklyGroupId === source.reservation.weeklyGroupId) : originals;
        const universityId = source.schedule.universityId ?? sameShift.find((trip) => trip.schedule.type === "volta")?.schedule.universityId;
        const candidates = sameShift.filter((trip) => !trip.schedule.universityId || trip.schedule.universityId === universityId);
        const goingTrips = candidates.filter((trip) => trip.reservation.schedule.type === "ida");
        const returnTrips = candidates.filter((trip) => trip.reservation.schedule.type === "volta");
        if (goingTrips.length !== 1 || returnTrips.length !== 1) throw new Error("A troca exige uma ida e uma volta identificadas para o mesmo turno e universidade");
        const going = goingTrips[0];
        const returning = returnTrips[0];
        if (![going, returning].every((trip) => canChangeTrip(trip.departureAt, now) && ["pending", "confirmed"].includes(trip.reservation.status))) throw new Error("As duas viagens originais precisam estar na grade e dentro do prazo de alteração");
        for (const trip of [going, returning]) {
          const run = trip.routeId && await tx.routeRun.findUnique({ where: { routeId_serviceDate: { routeId: trip.routeId, serviceDate: trip.serviceDate } } });
          if (trip.boarding || run && run.boardingState !== "pending") throw new Error("Uma das viagens já iniciou o embarque");
        }
        const newGoing = await validateSelection(tx, action.going, "ida", req.user, source.serviceDate, now);
        const newReturning = await validateSelection(tx, action.returning, "volta", req.user, source.serviceDate, now);
        if ((newGoing.route.schedule.universityId && newGoing.route.schedule.universityId !== newReturning.route.schedule.universityId) || newReturning.route.schedule.universityId !== universityId) throw new Error("Escolha ida e volta para a mesma universidade da sua grade");
        if (shift(newGoing.route.schedule.time) <= shift(going.schedule.time)) throw new Error("Escolha uma ida de um turno posterior: tarde ou noite");
        if (newReturning.departure <= newGoing.departure) throw new Error("O horário de volta precisa ser posterior ao de ida");
        for (const [trip, replacement] of [[going, newGoing], [returning, newReturning]] as const) {
          const regular = await tx.reservation.findFirst({ where: { userId: req.user.id, dayOfWeek: source.dayOfWeek, routeId: replacement.route.id, status: { in: ["pending", "confirmed"] } }, select: { id: true } });
          previous.push(trip);
          updated.push(await tx.tripOccurrence.update({ where: { id: trip.id }, data: { scheduleId: replacement.route.scheduleId, routeId: replacement.route.id, pickupPointId: replacement.pickupPointId, departureAt: replacement.departure, status: "confirmed", changedAt: now, changeReason: "shift_change", isRegular: Boolean(regular) }, include: tripInclude }));
        }
      } else {
        const candidates = action.action === "cancel-day" ? await tx.tripOccurrence.findMany({ where: { userId: req.user.id, serviceDate: source.serviceDate, departureAt: { gte: now }, status: "confirmed" }, include: { ...tripInclude, reservation: true } }) : [source];
        for (const trip of candidates) {
          const run = trip.routeId && await tx.routeRun.findUnique({ where: { routeId_serviceDate: { routeId: trip.routeId, serviceDate: trip.serviceDate } } });
          if (trip.boarding || run && run.boardingState !== "pending") { lockedCount++; continue; }
          if (!canChangeTrip(trip.departureAt, now)) { lockedCount++; continue; }
          if (action.action === "restore" && (!['pending', 'confirmed'].includes(trip.reservation.status) || trip.changeReason === "plan_removed")) throw new Error("Este horário foi retirado da grade; cadastre-o novamente em Meus Horários");
          if (action.action === "restore" && (!trip.schedule.active || trip.route?.active === false || trip.pickupPoint?.active === false)) throw new Error("Esta rota, horário ou ponto não está mais disponível");
          const status = action.action === "restore" ? "confirmed" : "canceled";
          if (trip.status === status) continue;
          previous.push(trip);
          updated.push(await tx.tripOccurrence.update({ where: { id: trip.id }, data: { status, changedAt: now, changeReason: action.action === "restore" ? "attendance_restored" : "student_absence" }, include: tripInclude }));
        }
      }
      return { previous, updated, lockedCount, date: source.serviceDate };
    });
    if (result.updated.length) {
      const message = parsed.data.action === "replace" || parsed.data.action === "replace-return" ? `Seus horários foram alterados somente para ${result.date}. A grade semanal foi mantida.` : parsed.data.action === "restore" ? `Sua presença foi restabelecida em ${result.date}.` : `Ausência registrada em ${result.date}. A grade semanal foi mantida.`;
      await createNotification({ userId: req.user.id, title: "Viagem atualizada", message, link: `/aluno?date=${result.date}`, metadata: { serviceDate: result.date, action: parsed.data.action } }).catch(() => console.error("Viagem salva; falha ao registrar a notificação do aluno."));
      const all = [...result.previous, ...result.updated];
      const routeIds = [...new Set(all.map((trip) => trip.routeId).filter((id): id is number => id !== null))];
      const runs = await prisma.routeRun.findMany({ where: { serviceDate: result.date, routeId: { in: routeIds } }, select: { routeId: true, driverId: true } });
      const assignedDriver = (trip) => runs.find((run) => run.routeId === trip.routeId)?.driverId ?? trip.route?.driver?.id;
      const driverIds = [...new Set(all.map(assignedDriver).filter(Boolean))];
      for (const driverId of driverIds) await createNotification({ userId: Number(driverId), title: "Lista de passageiros atualizada", message: `${req.user.nome ?? req.user.name} alterou uma viagem em ${result.date}. Consulte a lista dessa data.`, link: `/motorista/alunos?date=${result.date}`, metadata: { serviceDate: result.date } }).catch(() => console.error("Viagem salva; falha ao registrar a notificação do motorista."));
      for (const trip of all) {
        const event = { serviceDate: result.date, routeId: trip.routeId, tripId: trip.id };
        if (trip.routeId) emitToRoute(trip.routeId, "route:occupancy-updated", event);
        if (trip.route?.city?.id) emitToCity(trip.route.city.id, "driver:route-updated", event);
        const driverId = assignedDriver(trip);
        if (driverId) {
          emitToUser(driverId, "driver:attendance-changed", event);
          emitToUser(driverId, "route:occupancy-updated", event);
        }
      }
      emitToUser(req.user.id, "reservation:created", { serviceDate: result.date });
      await createAuditLog({ userId: req.user.id, cityId: req.user.cityId, action: "update", entity: "TripOccurrence", entityId: id, description: "Aluno alterou viagem somente nesta data", metadata: { action: parsed.data.action, serviceDate: result.date, before: result.previous.map((trip) => ({ id: trip.id, routeId: trip.routeId, scheduleId: trip.scheduleId, pickupPointId: trip.pickupPointId, departureAt: trip.departureAt.toISOString(), status: trip.status })), after: result.updated.map((trip) => ({ id: trip.id, routeId: trip.routeId, scheduleId: trip.scheduleId, pickupPointId: trip.pickupPointId, departureAt: trip.departureAt.toISOString(), status: trip.status })) }, ...getRequestAuditData(req, res) });
    }
    await syncCapacityForDate(result.date);
    return res.json({ trips: result.updated.map((trip) => tripView(trip)), lockedCount: result.lockedCount });
  } catch (error) { return res.status(400).json({ error: error instanceof Error ? error.message : "Não foi possível alterar a viagem" }); }
}

export async function removeWeeklyPlan(req, res) {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: "Horário inválido" });
  try {
    const now = new Date();
    await ensureTrips(localDate(now), now);
    const result = await prisma.$transaction(async (tx) => {
      const plan = await tx.reservation.findUnique({ where: { id } });
      if (!plan || plan.userId !== req.user.id) throw new Error("Horário não encontrado para seu usuário");
      await tx.reservation.update({ where: { id }, data: { status: "canceled" } });
      const trips = await tx.tripOccurrence.findMany({ where: { reservationId: id, departureAt: { gte: now }, status: "confirmed" }, include: { boarding: true } });
      const editableIds: number[] = [];
      for (const trip of trips) {
        const run = trip.routeId && await tx.routeRun.findUnique({ where: { routeId_serviceDate: { routeId: trip.routeId, serviceDate: trip.serviceDate } } });
        if (!trip.boarding && (!run || run.boardingState === "pending") && canChangeTrip(trip.departureAt, now)) editableIds.push(trip.id);
      }
      await tx.tripOccurrence.updateMany({ where: { id: { in: editableIds } }, data: { status: "canceled", changedAt: now, changeReason: "plan_removed" } });
      return { lockedCount: trips.length - editableIds.length, routeIds: [...new Set([plan.routeId, ...trips.map((trip) => trip.routeId)].filter((routeId): routeId is number => routeId !== null))] };
    });
    emitToUser(req.user.id, "reservation:canceled", { reservationId: id });
    const affectedRoutes = await prisma.transportRoute.findMany({ where: { id: { in: result.routeIds } }, select: { id: true, cityId: true, driverId: true } });
    for (const route of affectedRoutes) {
      const event = { reservationId: id, routeId: route.id };
      emitToRoute(route.id, "route:occupancy-updated", event);
      emitToCity(route.cityId, "route:occupancy-updated", event);
      if (route.driverId) emitToUser(route.driverId, "route:occupancy-updated", event);
    }
    await createAuditLog({ userId: req.user.id, cityId: req.user.cityId, action: "cancel", entity: "Reservation", entityId: id, description: "Aluno retirou horário da grade semanal; viagens dentro da última hora foram preservadas", ...getRequestAuditData(req, res) });
    const dates = await prisma.tripOccurrence.findMany({ where: { reservationId: id, serviceDate: { gte: localDate() } }, select: { serviceDate: true }, distinct: ["serviceDate"] });
    for (const { serviceDate } of dates) await syncCapacityForDate(serviceDate);
    return res.json(result);
  } catch (error) { return res.status(400).json({ error: error instanceof Error ? error.message : "Não foi possível retirar o horário" }); }
}
