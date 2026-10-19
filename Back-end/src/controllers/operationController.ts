import { z } from "zod";
import jwt from "jsonwebtoken";
import QRCode from "qrcode";
import { prisma } from "../lib/prisma";
import { ensureTrips, requestedDate, tripInclude, tripView } from "../services/tripService";
import { checkBoardingRun, ensureRuns, notifyOperation, runInclude, suspensionFor, runUnavailableReason } from "../services/operationService";
import { canUseRoute, passengerCityIds } from "../services/partnershipService";
import { addDays, departureAt, localDate, validDate, weekDay } from "../utils/tripDate";
import { createAuditLog, getRequestAuditData } from "../utils/audit";
import { createNotification } from "../services/notificationService";
import { syncCapacityForDate } from "../services/capacityService";
import { datedSchedule } from "../utils/datedSchedule";

const dateSchema = z.string().refine(validDate, "Data inválida");
export const operationHandler = (fn) => async (req, res) => { try { await fn(req, res); } catch (error) { return res.status(400).json({ error: error instanceof z.ZodError ? error.issues[0]?.message : error instanceof Error && !("code" in error) ? error.message : "Não foi possível concluir a operação" }); } };
async function audit(req, res, entity: string, id: number, description: string, metadata = {}) { await createAuditLog({ userId: req.user.id, cityId: req.user.cityId, action: "update", entity, entityId: id, description, metadata, ...getRequestAuditData(req, res) }); }

export const getRuns = operationHandler(async (req, res) => {
  const date = requestedDate(req.query.date); await ensureTrips(date);
  const runs = await prisma.routeRun.findMany({ where: { serviceDate: date, ...(req.user.role === "driver" ? { driverId: req.user.id } : { route: { cityId: req.user.cityId } }) }, include: runInclude, orderBy: { route: { schedule: { time: "asc" } } } });
  const response = [];
  for (const run of runs) {
    const trips = await prisma.tripOccurrence.findMany({ where: { routeId: run.routeId, serviceDate: date, user: { status: "active" } }, include: { ...tripInclude, user: { select: { id: true, nome: true, accessibilityCategories: true, accessibilityNeeds: true, institution: true } } }, orderBy: { user: { nome: "asc" } } });
    const suspension = await suspensionFor(prisma, run.route, date);
    run.route.schedule = datedSchedule(trips, run.route.schedule);
    response.push({ ...run, suspended: Boolean(suspension), suspensionReason: suspension?.reason ?? null, unavailable: Boolean(runUnavailableReason(run)), unavailableReason: runUnavailableReason(run), passengers: trips.map((trip) => tripView(trip)), currentCount: trips.filter((trip) => trip.status === "confirmed").length, boardedCount: trips.filter((trip) => trip.boarding).length });
  }
  return res.json(response);
});

export const listSuspensions = operationHandler(async (req, res) => res.json(await prisma.suspension.findMany({ where: { cityId: req.user.cityId }, orderBy: { startsOn: "desc" } })));

export const saveSuspension = operationHandler(async (req, res) => {
  const data = z.object({ startsOn: dateSchema, endsOn: dateSchema, routeIds: z.array(z.number().int().positive()).max(500).default([]), reason: z.string().trim().min(5).max(500) }).parse(req.body);
  if (data.startsOn < localDate() || data.endsOn < data.startsOn || data.endsOn > addDays(data.startsOn, 366)) throw new Error("Informe um período atual ou futuro de até um ano");
  const routeIds = [...new Set(data.routeIds)];
  if (routeIds.length !== await prisma.transportRoute.count({ where: { id: { in: routeIds }, cityId: req.user.cityId } })) throw new Error("Uma rota selecionada pertence a outro município");
  const suspension = await prisma.$transaction(async (tx) => {
    const running = await tx.routeRun.count({ where: { serviceDate: { gte: data.startsOn, lte: data.endsOn }, boardingState: { in: ["open", "closed"] }, route: { cityId: req.user.cityId }, ...(routeIds.length ? { routeId: { in: routeIds } } : {}) } });
    if (running) throw new Error("O período inclui embarque iniciado ou encerrado; selecione somente viagens que ainda não começaram");
    return tx.suspension.create({ data: { startsOn: data.startsOn, endsOn: data.endsOn, reason: data.reason, routeIds, cityId: req.user.cityId } });
  });
  await notifySuspension(suspension, false);
  await audit(req, res, "Suspension", suspension.id, "Calendário de suspensão criado", { startsOn: data.startsOn, endsOn: data.endsOn, routeIds });
  return res.status(201).json(suspension);
});

async function notifySuspension(item, restored: boolean) {
  const ids = item.routeIds as number[];
  const routeWhere = { cityId: item.cityId, ...(ids.length ? { id: { in: ids } } : {}) };
  const days: string[] = [];
  for (let date = item.startsOn; date <= item.endsOn; date = addDays(date, 1)) if (!days.includes(weekDay(date))) days.push(weekDay(date));
  const [plans, trips, routes, admins, assigned] = await Promise.all([
    prisma.reservation.findMany({ where: { status: { in: ["pending", "confirmed"] }, dayOfWeek: { in: days }, route: routeWhere }, select: { userId: true } }),
    prisma.tripOccurrence.findMany({ where: { serviceDate: { gte: item.startsOn, lte: item.endsOn }, route: routeWhere }, select: { userId: true } }),
    prisma.routeRun.findMany({ where: { serviceDate: { gte: item.startsOn, lte: item.endsOn }, route: routeWhere }, select: { driverId: true } }),
    prisma.user.findMany({ where: { cityId: item.cityId, role: "admin", status: "active" }, select: { id: true } }),
    prisma.transportRoute.findMany({ where: routeWhere, select: { driverId: true } }),
  ]);
  const adminIds = new Set(admins.map((admin) => admin.id));
  const driverIds = new Set([...routes, ...assigned].map((run) => run.driverId).filter((id): id is number => Boolean(id)));
  for (const userId of new Set([...plans, ...trips].map((trip) => trip.userId).concat([...driverIds], [...adminIds]))) await createNotification({ userId, title: restored ? "Suspensão retirada" : "Transporte suspenso", message: `${item.startsOn} a ${item.endsOn}: ${item.reason}. ${restored ? "Consulte a viagem: outras suspensões ainda podem estar vigentes. Suas ausências individuais foram mantidas." : "A grade semanal foi mantida."}`, link: adminIds.has(userId) ? `/admin/operacao?date=${item.startsOn}` : driverIds.has(userId) ? `/motorista/embarque?date=${item.startsOn}` : `/aluno?date=${item.startsOn}`, metadata: { source: "operation_calendar", suspensionId: item.id } });
}

export const revokeSuspension = operationHandler(async (req, res) => {
  const current = await prisma.suspension.findFirst({ where: { id: Number(req.params.id), cityId: req.user.cityId, active: true } });
  if (!current) throw new Error("Suspensão não encontrada");
  const item = await prisma.suspension.update({ where: { id: current.id }, data: { active: false } });
  await notifySuspension(item, true); await audit(req, res, "Suspension", item.id, "Suspensão retirada sem alterar ausências dos alunos");
  return res.json(item);
});

export const substituteRun = operationHandler(async (req, res) => {
  const data = z.object({ driverId: z.number().int().positive().optional(), vehicleId: z.number().int().positive().optional(), reason: z.string().trim().min(5).max(500) }).parse(req.body);
  const run = await prisma.$transaction(async (tx) => {
    const current = await tx.routeRun.findUnique({ where: { id: Number(req.params.id) }, include: runInclude });
    if (!current || current.route.cityId !== req.user.cityId) throw new Error("Viagem não encontrada no seu município");
    if (current.serviceDate < localDate() || current.boardingState === "closed") throw new Error("Viagem encerrada não pode receber substituição");
    const driver = await tx.user.findFirst({ where: { id: data.driverId ?? current.driverId ?? -1, cityId: req.user.cityId, role: "driver", status: "active", mustChangePassword: false } });
    const vehicle = await tx.vehicle.findFirst({ where: { id: data.vehicleId ?? current.vehicleId ?? -1, cityId: req.user.cityId, active: true, maintenanceBlocked: false } });
    if (!driver || !vehicle) throw new Error("Selecione motorista e veículo disponíveis do seu município");
    const updated = await tx.routeRun.update({ where: { id: current.id }, data: { driverId: driver.id, vehicleId: vehicle.id, substitutionReason: data.reason }, include: runInclude });
    return { current, updated };
  });
  await notifyOperation(run.updated, "Substituição na viagem", `Motorista: ${run.updated.driver.nome}. Veículo: ${run.updated.vehicle.plate}. Motivo: ${data.reason}`, run.current.driverId ? [run.current.driverId] : []);
  await audit(req, res, "RouteRun", run.updated.id, "Substituição pontual de motorista/veículo", { beforeDriverId: run.current.driverId, beforeVehicleId: run.current.vehicleId, driverId: run.updated.driverId, vehicleId: run.updated.vehicleId, reason: data.reason });
  await syncCapacityForDate(run.updated.serviceDate); return res.json(run.updated);
});

export const operateBoarding = operationHandler(async (req, res) => {
  const { action } = z.object({ action: z.enum(["open", "close"]) }).parse(req.body);
  const result = await prisma.$transaction(async (tx) => {
    const run = await checkBoardingRun(tx, Number(req.params.id), req.user.id, action === "close");
    if (action === "open" && run.boardingState !== "pending" || action === "close" && run.boardingState !== "open") throw new Error("Estado do embarque incompatível com a ação");
    await tx.routeRun.update({ where: { id: run.id }, data: { boardingState: action === "open" ? "open" : "closed", ...(action === "open" ? { openedAt: new Date() } : { closedAt: new Date() }) } });
    const absent = action === "close" ? await tx.tripOccurrence.updateMany({ where: { routeId: run.routeId, serviceDate: run.serviceDate, status: "confirmed", boarding: { is: null } }, data: { status: "absent", changedAt: new Date(), changeReason: "did_not_board" } }) : { count: 0 };
    return { run, absent: absent.count };
  });
  await audit(req, res, "RouteRun", result.run.id, action === "open" ? "Embarque aberto" : "Embarque encerrado", { didNotBoard: result.absent });
  await notifyOperation(result.run, action === "open" ? "Embarque aberto" : "Embarque encerrado", action === "open" ? "Apresente o QR Code ao motorista." : "Os registros de embarque e de quem não embarcou estão disponíveis.");
  return res.json({ ok: true, didNotBoard: result.absent });
});

export const getBoardingQr = operationHandler(async (req, res) => {
  const trip = await prisma.tripOccurrence.findFirst({ where: { id: Number(req.params.id), userId: req.user.id, status: "confirmed" }, include: { user: true, route: true } });
  if (!trip?.route || !trip.route.active || trip.serviceDate < localDate() || await suspensionFor(prisma, trip.route, trip.serviceDate)) throw new Error("QR Code indisponível para esta viagem");
  const run = await prisma.routeRun.findUnique({ where: { routeId_serviceDate: { routeId: trip.routeId, serviceDate: trip.serviceDate } } });
  if (!run || run.boardingState === "closed") throw new Error("Embarque encerrado");
  const exp = Math.floor(departureAt(trip.serviceDate, "23:59").getTime() / 1000) + 60;
  const token = jwt.sign({ purpose: "boarding", tripId: trip.id, runId: run.id, userId: trip.userId, version: trip.user.authVersion, exp }, process.env.JWT_ACCESS_SECRET, { algorithm: "HS256" });
  res.set("Cache-Control", "no-store"); return res.json({ image: await QRCode.toDataURL(token, { width: 480, margin: 4 }), token, serviceDate: trip.serviceDate });
});

export const recordBoarding = operationHandler(async (req, res) => {
  const data = z.discriminatedUnion("method", [z.object({ method: z.literal("qr"), token: z.string().max(4096) }), z.object({ method: z.literal("manual"), tripId: z.number().int().positive().optional(), userId: z.number().int().positive().optional(), justification: z.string().trim().min(5).max(500) })]).parse(req.body);
  let claims: any;
  if (data.method === "qr") { claims = jwt.verify(data.token, process.env.JWT_ACCESS_SECRET, { algorithms: ["HS256"] }); if (claims.purpose !== "boarding" || claims.runId !== Number(req.params.id)) throw new Error("QR Code de outra viagem ou inválido"); }
  const record = await prisma.$transaction(async (tx) => {
    const run = await checkBoardingRun(tx, Number(req.params.id), req.user.id);
    if (run.boardingState !== "open") throw new Error("Abra o embarque antes de registrar passageiros");
    let trip = await tx.tripOccurrence.findFirst({ where: { ...(data.method === "qr" ? { id: claims.tripId, userId: claims.userId } : data.tripId ? { id: data.tripId } : { userId: data.userId ?? -1 }), routeId: run.routeId, serviceDate: run.serviceDate }, include: { user: true } });
    if (!trip && data.method === "manual" && data.userId) {
      const user = await tx.user.findFirst({ where: { id: data.userId, role: "student", status: "active" } });
      if (!user || !await canUseRoute(tx, user.cityId, run.route, run.serviceDate)) throw new Error("Aluno ativo não autorizado nesta rota");
      const plan = await tx.reservation.create({ data: { userId: user.id, scheduleId: run.route.scheduleId, routeId: run.routeId, status: "canceled" } });
      trip = await tx.tripOccurrence.create({ data: { reservationId: plan.id, userId: user.id, userCityIdSnapshot: user.cityId, routeId: run.routeId, scheduleId: run.route.scheduleId, serviceDate: run.serviceDate, dayOfWeek: weekDay(run.serviceDate), departureAt: departureAt(run.serviceDate, run.route.schedule.time), isRegular: false, changeReason: "driver_exception", status: "confirmed" }, include: { user: true } });
    }
    if (!trip || trip.status !== "confirmed" || trip.user.status !== "active") throw new Error("Aluno sem presença prevista ativa nesta viagem");
    if (data.method === "qr" && trip.user.authVersion !== claims.version) throw new Error("QR Code de uma sessão anterior; solicite um novo");
    if (await tx.boardingRecord.findUnique({ where: { tripId: trip.id } })) throw new Error("Embarque já registrado; QR Code não pode ser reutilizado");
    return tx.boardingRecord.create({ data: { tripId: trip.id, runId: run.id, recordedById: req.user.id, method: data.method, justification: data.method === "manual" ? data.justification : null } });
  });
  await audit(req, res, "BoardingRecord", record.id, "Embarque registrado", { tripId: record.tripId, method: record.method, justification: record.justification });
  const run = await prisma.routeRun.findUnique({ where: { id: record.runId }, include: runInclude }); await syncCapacityForDate(run.serviceDate);
  return res.status(201).json(record);
});

export const searchBoardingStudents = operationHandler(async (req, res) => {
  const run = await checkBoardingRun(prisma, Number(req.params.id), req.user.id);
  const q = String(req.query.q ?? "").trim(); if (q.length < 3) return res.json([]);
  const users = await prisma.user.findMany({ where: { role: "student", status: "active", cityId: { in: await passengerCityIds(prisma, run.route, run.serviceDate) }, OR: [{ nome: { contains: q } }, { email: q.toLowerCase() }] }, select: { id: true, nome: true, institution: true, cityId: true }, orderBy: { nome: "asc" }, take: 30 });
  const available = [];
  for (const user of users) if (await canUseRoute(prisma, user.cityId, run.route, run.serviceDate)) available.push({ id: user.id, nome: user.nome, institution: user.institution });
  return res.json(available);
});

export const announceDelay = operationHandler(async (req, res) => {
  const data = z.object({ delayMinutes: z.number().int().min(0).max(720), note: z.string().trim().min(5).max(500) }).parse(req.body);
  const current = await prisma.routeRun.findUnique({ where: { id: Number(req.params.id) }, include: runInclude });
  if (!current || current.serviceDate !== localDate() || current.boardingState === "closed" || (req.user.role === "driver" ? current.driverId !== req.user.id : current.route.cityId !== req.user.cityId)) throw new Error("Viagem indisponível para aviso");
  const run = await prisma.routeRun.update({ where: { id: current.id }, data: { delayMinutes: data.delayMinutes, delayNote: data.note }, include: runInclude });
  await notifyOperation(run, "Previsão da viagem atualizada", `Atraso previsto: ${data.delayMinutes} minutos. ${data.note}`);
  await audit(req, res, "RouteRun", run.id, "Aviso de atraso enviado", data); return res.json(run);
});
