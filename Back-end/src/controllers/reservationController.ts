import { NotificationType } from "@prisma/client";
import { prisma } from "../lib/prisma";
import { randomUUID } from "node:crypto";
import { canUseRoute } from "../services/partnershipService";
import { ensureTrips } from "../services/tripService";
import { localDate } from "../utils/tripDate";
import { emitToCity, emitToRoute, emitToUser } from "../lib/socket";
import { createNotification } from "../services/notificationService";
import { createAuditLog, getRequestAuditData } from "../utils/audit";
import {
  createReservationSchema,
  createRoundTripReservationSchema,
} from "../validators/reservationSchemas";

function tripLabel(type) {
  return type === "volta" ? "volta" : "ida";
}

function getHour(time) {
  const hour = Number(String(time ?? "").split(":")[0]);
  return Number.isFinite(hour) ? hour : -1;
}

function shiftFromTime(time) {
  const hour = getHour(time);
  if (hour >= 18) return "noite";
  if (hour >= 12) return "tarde";
  return "manha";
}

async function notifyUser(userId: number, title: string, message: string, type: NotificationType = NotificationType.info, metadata: Record<string, unknown> = {}) {
  const notification = await createNotification({ userId, title, message, type, metadata });
  return notification;
}

async function buildRouteLivePayload(routeId: number, reservationId?: number) {
  const serviceDate = localDate();
  await ensureTrips(serviceDate);
  const route = await prisma.transportRoute.findUnique({
    where: { id: routeId },
    include: {
      city: true,
      vehicle: true,
      driver: { select: { id: true, nome: true, email: true } },
      schedule: { include: { university: true } },
      points: { include: { pickupPoint: true }, orderBy: { order: "asc" } },
      trips: {
        where: { serviceDate, user: { status: "active" } },
        include: { user: { select: { id: true, nome: true, email: true, phone: true, institution: true, city: true } }, pickupPoint: true },
        orderBy: [{ dayOfWeek: "asc" }, { createdAt: "asc" }],
      },
    },
  });
  if (!route) return null;
  const confirmedCount = route.trips.filter((item) => item.status === "confirmed").length;
  const pendingCount = 0;
  const capacity = route.vehicle?.capacity ?? null;
  return { serviceDate, routeId: route.id, reservationId, cityId: route.cityId, driverId: route.driverId, scheduleId: route.scheduleId, capacity, currentCount: confirmedCount, pendingCount, overcapacity: Boolean(capacity && confirmedCount > capacity) };
}

async function emitRouteLiveUpdate(routeId: number, reservationId?: number, eventName = "driver:route-updated") {
  const payload = await buildRouteLivePayload(routeId, reservationId);
  if (!payload) return;
  emitToRoute(routeId, eventName, payload);
  emitToCity(payload.cityId, eventName, payload);
  if (payload.driverId) emitToUser(payload.driverId, eventName, payload);
  return payload;
}

async function emitOccupancy(routeId, reservationId, scheduleId, dayOfWeek, status = "confirmed") {
  const payload = await emitRouteLiveUpdate(routeId, reservationId, "driver:route-updated");
  if (!payload) return;
  const occupancyPayload = { reservationId, routeId, cityId: payload.cityId, scheduleId, dayOfWeek, status, capacity: payload.capacity, currentCount: payload.currentCount, pendingCount: payload.pendingCount, overcapacity: payload.overcapacity };
  emitToRoute(routeId, "route:occupancy-updated", occupancyPayload);
  emitToCity(payload.cityId, "route:occupancy-updated", occupancyPayload);
  if (payload.driverId) emitToUser(payload.driverId, "route:occupancy-updated", occupancyPayload);
}

async function validateReservationInput(tx, user, input, expectedType) {
  const schedule = await tx.schedule.findUnique({ where: { id: input.scheduleId }, include: { university: true } });
  if (!schedule || !schedule.active) throw new Error("Horário não encontrado ou inativo");
  if (schedule.type !== expectedType) throw new Error(expectedType === "ida" ? "Selecione uma rota de ida válida" : "Selecione uma rota de volta válida");
  const route = await tx.transportRoute.findUnique({ where: { id: input.routeId }, include: { vehicle: true, points: { include: { pickupPoint: true } }, reservations: { where: { status: "confirmed" } } } });
  if (!route) throw new Error("Rota não encontrada");
  if (!route.active) throw new Error("Rota inativa");
  if (route.scheduleId !== schedule.id) throw new Error("A rota não pertence ao horário informado");
  if (!await canUseRoute(tx, user.cityId, route)) throw new Error("A rota não está disponível para sua cidade");
  const activePoints = route.points.filter((item) => item.pickupPoint?.active !== false);
  const matchingPoints = activePoints.filter((item) => item.pickupPoint?.type === expectedType);
  if (input.pickupPointId) {
    const routePoint = matchingPoints.find((item) => item.pickupPointId === input.pickupPointId);
    if (!routePoint) throw new Error(expectedType === "ida" ? "Ponto de ida não pertence à rota" : "Ponto de volta não pertence à rota");
    const point = routePoint.pickupPoint;
    if (point.cityId !== route.cityId) throw new Error("Ponto não pertence à cidade da rota");
    if (point.type !== schedule.type) throw new Error("Ponto incompatível com o tipo do horário");
    if (point.type === "volta" && schedule.universityId && point.universityId !== schedule.universityId) throw new Error("Ponto de volta não pertence à universidade selecionada");
  } else if (matchingPoints.length > 1) throw new Error(expectedType === "ida" ? "Selecione um ponto de ida" : "Selecione um ponto de volta");
  const pickupPointId = input.pickupPointId ?? (matchingPoints.length === 1 ? matchingPoints[0].pickupPointId : null);
  return { schedule, route, pickupPointId };
}

export async function createReservation(req, res) {
  const user = req.user;
  const parsed = createReservationSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Dados inválidos", details: parsed.error.flatten() });
  const { scheduleId, routeId, pickupPointId, dayOfWeek } = parsed.data;
  if (!user?.cityId) return res.status(403).json({ error: "Usuário sem cidade definida" });
  if (user.role !== "student") return res.status(403).json({ error: "Apenas alunos podem criar reservas" });
  const schedule = await prisma.schedule.findUnique({ where: { id: scheduleId }, include: { university: true } });
  if (!schedule || !schedule.active) return res.status(404).json({ error: "Horário não encontrado ou inativo" });
  const route = routeId ? await prisma.transportRoute.findUnique({ where: { id: routeId }, include: { vehicle: true, points: { include: { pickupPoint: true } }, reservations: { where: { status: "confirmed" } } } }) : null;
  if (routeId && !route) return res.status(404).json({ error: "Rota não encontrada" });
  if (route && !route.active) return res.status(400).json({ error: "Rota inativa" });
  if (route && route.scheduleId !== scheduleId) return res.status(400).json({ error: "A rota não pertence ao horário informado" });
  if (route && !await canUseRoute(prisma, user.cityId, route)) return res.status(403).json({ error: "A rota não pertence à sua cidade" });
  if (pickupPointId) {
    const point = await prisma.pickupPoint.findUnique({ where: { id: pickupPointId } });
    if (!point || !point.active) return res.status(404).json({ error: "Ponto não encontrado ou inativo" });
    if (point.cityId !== (route?.cityId ?? user.cityId)) return res.status(403).json({ error: "Ponto não pertence à sua cidade" });
    if (point.type !== schedule.type) return res.status(400).json({ error: "Ponto incompatível com o tipo do horário" });
    if (point.type === "volta" && schedule.universityId && point.universityId !== schedule.universityId) return res.status(400).json({ error: "Ponto de volta não pertence à universidade selecionada" });
    if (routeId) { const routePoint = route?.points.find((item) => item.pickupPointId === pickupPointId); if (!routePoint) return res.status(400).json({ error: "Ponto não pertence à rota" }); }
  } else if ((route?.points.length ?? 0) > 1) return res.status(400).json({ error: "Selecione um ponto para esta rota" });
  const activeExisting = await prisma.reservation.findFirst({ where: { userId: user.id, scheduleId, dayOfWeek: dayOfWeek ?? null, status: { in: ["pending", "confirmed"] } } });
  if (activeExisting) return res.status(409).json({ error: "Você já possui horário salvo para este período" });
  const reservation = await prisma.reservation.create({ data: { userId: user.id, scheduleId, routeId, pickupPointId, dayOfWeek, status: "confirmed" }, include: { schedule: { include: { university: true } }, route: { include: { city: true, vehicle: true } }, pickupPoint: true } });
  await notifyUser(user.id, "Horário adicionado à grade", `${dayOfWeek}: sua presença é automática na ${tripLabel(reservation.schedule.type)} às ${reservation.schedule.time}. Informe ausência por data até 1 hora antes da saída.`, NotificationType.info, { source: "weekly_plan_created", reservationId: reservation.id });
  if (route) { emitToUser(user.id, "reservation:created", reservation); await emitOccupancy(route.id, reservation.id, scheduleId, dayOfWeek, "confirmed"); }
  await createAuditLog({ userId: user.id, cityId: user.cityId, action: "create", entity: "Reservation", entityId: reservation.id, description: "Aluno adicionou horário à grade com presença automática", metadata: { scheduleId, routeId, pickupPointId, status: "pending" }, ...getRequestAuditData(req, res) });
  return res.status(201).json(reservation);
}

export async function createRoundTripReservation(req, res) {
  const user = req.user;
  const parsed = createRoundTripReservationSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Dados inválidos", details: parsed.error.flatten() });
  if (!user?.cityId) return res.status(403).json({ error: "Usuário sem cidade definida" });
  if (user.role !== "student") return res.status(403).json({ error: "Apenas alunos podem criar reservas" });
  const { dayOfWeek, shift, going, returning } = parsed.data;
  try {
    const result = await prisma.$transaction(async (tx) => {
      const activeExistingForDay = await tx.reservation.findFirst({ where: { userId: user.id, dayOfWeek, status: { in: ["pending", "confirmed"] } }, include: { schedule: true } });
      if (activeExistingForDay) throw new Error("Você já possui horário salvo para este dia. Remova o horário atual antes de cadastrar outro.");
      const goingData = await validateReservationInput(tx, user, going, "ida");
      const returningData = await validateReservationInput(tx, user, returning, "volta");
      if (goingData.schedule.universityId && returningData.schedule.universityId && goingData.schedule.universityId !== returningData.schedule.universityId) throw new Error("A ida e a volta precisam ser da mesma universidade");
      if (shiftFromTime(goingData.schedule.time) !== shift) throw new Error("A ida não pertence ao turno escolhido");
      if (returningData.schedule.time <= goingData.schedule.time) throw new Error("A volta precisa ser posterior à ida");
      const weeklyGroupId = randomUUID();
      const goingReservation = await tx.reservation.create({ data: { userId: user.id, scheduleId: going.scheduleId, routeId: going.routeId, pickupPointId: goingData.pickupPointId, dayOfWeek, weeklyGroupId, status: "confirmed" }, include: { schedule: { include: { university: true } }, route: { include: { city: true, vehicle: true, driver: { select: { id: true, nome: true } } } }, pickupPoint: true } });
      const returnReservation = await tx.reservation.create({ data: { userId: user.id, scheduleId: returning.scheduleId, routeId: returning.routeId, pickupPointId: returningData.pickupPointId, dayOfWeek, weeklyGroupId, status: "confirmed" }, include: { schedule: { include: { university: true } }, route: { include: { city: true, vehicle: true, driver: { select: { id: true, nome: true } } } }, pickupPoint: true } });
      return { going: goingReservation, returning: returnReservation };
    });
    await notifyUser(user.id, "Grade semanal atualizada", `${dayOfWeek}: ida e volta salvas com presença automática. Se não for, avise até 1 hora antes da saída da viagem.`, NotificationType.info, { source: "weekly_plan_created", dayOfWeek, shift });
    if (result.going.routeId) await emitOccupancy(result.going.routeId, result.going.id, result.going.scheduleId, dayOfWeek, "confirmed");
    if (result.returning.routeId) await emitOccupancy(result.returning.routeId, result.returning.id, result.returning.scheduleId, dayOfWeek, "confirmed");
    await createAuditLog({ userId: user.id, cityId: user.cityId, action: "create", entity: "Reservation", entityId: `${result.going.id},${result.returning.id}`, description: "Aluno adicionou ida e volta à grade com presença automática", metadata: { dayOfWeek, shift, going, returning, status: "pending" }, ...getRequestAuditData(req, res) });
    return res.status(201).json(result);
  } catch (error) { return res.status(400).json({ error: error instanceof Error ? error.message : "Erro ao salvar horário completo" }); }
}

export async function getMyReservations(req, res) {
  const reservations = await prisma.reservation.findMany({ where: { userId: req.user.id }, include: { schedule: { include: { university: true } }, route: { include: { city: true, vehicle: true, driver: { select: { id: true, nome: true } } } }, pickupPoint: true }, orderBy: { createdAt: "desc" } });
  return res.json(reservations.map((plan) => ({ ...plan, status: plan.status === "pending" ? "confirmed" : plan.status })));
}

export async function confirmReservation(req, res) {
  return res.status(409).json({ error: "A presença é automática. Para desfazer uma ausência, use Minha Viagem por data." });
}
export async function cancelReservation(req, res) {
  return res.status(409).json({ error: "Informe ausência na viagem por data ou retire o horário em Meus Horários." });
}
