import { prisma } from "../lib/prisma";
import { emitToCity, emitToUser } from "../lib/socket";
import { createNotification } from "./notificationService";
import { localDate } from "../utils/tripDate";

export const runInclude = { route: { include: { schedule: { include: { university: true } }, city: true } }, driver: { select: { id: true, nome: true, status: true, mustChangePassword: true } }, vehicle: true } as const;

export function runUnavailableReason(run) {
  if (run.serviceDate < localDate()) return null;
  if (!run.route.active || !run.route.schedule.active) return "Rota ou horário desativado";
  if (!run.vehicle?.active || run.vehicle.maintenanceBlocked) return "Veículo indisponível; aguarde a administração definir a substituição";
  if (!run.driver || run.driver.status !== "active" || run.driver.mustChangePassword) return "Motorista indisponível; aguarde a administração definir a substituição";
  return null;
}

export async function ensureRuns(date: string, db: any = prisma) {
  const routes = await db.transportRoute.findMany({ where: { active: true } });
  for (const route of routes) {
    await db.routeRun.upsert({ where: { routeId_serviceDate: { routeId: route.id, serviceDate: date } }, create: { routeId: route.id, serviceDate: date, driverId: route.driverId, vehicleId: route.vehicleId }, update: {} });
    if (date >= localDate()) await db.routeRun.updateMany({ where: { routeId: route.id, serviceDate: date, boardingState: "pending", substitutionReason: null }, data: { driverId: route.driverId, vehicleId: route.vehicleId } });
  }
}

export async function suspensionFor(db, route, date: string) {
  const suspensions = await db.suspension.findMany({ where: { cityId: route.cityId, active: true, startsOn: { lte: date }, endsOn: { gte: date } } });
  return suspensions.find((item) => Array.isArray(item.routeIds) && (!item.routeIds.length || item.routeIds.includes(route.id))) ?? null;
}

export async function notifyOperation(run, title: string, message: string, extraIds: number[] = []) {
  const [passengers, admins] = await Promise.all([
    prisma.tripOccurrence.findMany({ where: { routeId: run.routeId, serviceDate: run.serviceDate, user: { status: "active" } }, select: { userId: true } }),
    prisma.user.findMany({ where: { cityId: run.route.cityId, role: "admin", status: "active" }, select: { id: true } }),
  ]);
  const adminIds = new Set(admins.map((admin) => admin.id));
  for (const userId of new Set([...passengers.map((item) => item.userId), ...adminIds, ...(run.driverId ? [run.driverId] : []), ...extraIds])) {
    const link = adminIds.has(userId) ? `/admin/operacao?date=${run.serviceDate}` : userId === run.driverId || extraIds.includes(userId) ? `/motorista/embarque?date=${run.serviceDate}` : `/aluno?date=${run.serviceDate}`;
    await createNotification({ userId, title, message: `${run.route.name} · ${run.serviceDate}: ${message}`, link, metadata: { source: "operation", runId: run.id, serviceDate: run.serviceDate } });
    emitToUser(userId, "operation:updated", { runId: run.id, serviceDate: run.serviceDate });
  }
  emitToCity(run.route.cityId, "route:occupancy-updated", { routeId: run.routeId, serviceDate: run.serviceDate });
}

export async function enrichTrip(trip) {
  if (!trip.routeId) return trip;
  const run = await prisma.routeRun.findUnique({ where: { routeId_serviceDate: { routeId: trip.routeId, serviceDate: trip.serviceDate } }, include: runInclude });
  const suspension = trip.route && await suspensionFor(prisma, trip.route, trip.serviceDate);
  return { ...trip, operation: run ? { id: run.id, boardingState: run.boardingState, delayMinutes: run.delayMinutes, delayNote: run.delayNote, suspended: Boolean(suspension), suspensionReason: suspension?.reason ?? null, unavailable: Boolean(runUnavailableReason(run)), unavailableReason: runUnavailableReason(run), driver: run.driver, vehicle: run.vehicle } : null, route: run ? { ...trip.route, driver: run.driver, vehicle: run.vehicle } : trip.route };
}

export async function checkBoardingRun(db, id: number, driverId: number, allowUnavailable = false) {
  const run = await db.routeRun.findUnique({ where: { id }, include: runInclude });
  if (!run || run.driverId !== driverId) throw new Error("Viagem não atribuída ao seu usuário");
  if (run.serviceDate !== localDate()) throw new Error("O embarque só pode ser operado na data da viagem");
  if (!allowUnavailable && (!run.route.active || !run.route.schedule.active)) throw new Error("Rota ou horário inativo");
  if (await suspensionFor(db, run.route, run.serviceDate)) throw new Error("Viagem suspensa pela administração");
  if (!allowUnavailable && (!run.vehicle?.active || run.vehicle.maintenanceBlocked)) throw new Error("Veículo indisponível; aguarde a substituição pela administração");
  return run;
}
