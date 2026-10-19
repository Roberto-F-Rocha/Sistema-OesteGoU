import { prisma } from "../lib/prisma";
import { priorityView } from "./priorityService";
import { emitToCity, emitToUser } from "../lib/socket";
import { localDate } from "../utils/tripDate";
import { suspensionFor } from "./operationService";
import { deliverNotification } from "./notificationService";
import { datedSchedule } from "../utils/datedSchedule";

export function capacityView(count: number, capacity: number | null) {
  return { currentCount: count, capacity, full: Boolean(capacity && count >= capacity), overcapacity: Boolean(capacity && count > capacity) };
}

export async function syncRouteCapacity(routeId: number, serviceDate: string) {
  const result = await prisma.$transaction(async (tx) => {
    const route = await tx.transportRoute.findUnique({ where: { id: routeId }, include: { vehicle: true, schedule: true } });
    if (!route) return null;
    const run = await tx.routeRun.findUnique({ where: { routeId_serviceDate: { routeId, serviceDate } }, include: { vehicle: true } });
    if (run) { route.vehicle = run.vehicle; route.driverId = run.driverId; }
    const trips = await tx.tripOccurrence.findMany({ where: { routeId, serviceDate, status: "confirmed", user: { status: "active" } }, include: { schedule: true, user: { select: { nome: true, accessibilityCategories: true } } }, orderBy: { id: "asc" } });
    route.schedule = datedSchedule(trips, route.schedule);
    const capacity = route.vehicle?.capacity ?? null;
    const view = capacityView(trips.length, capacity);
    const suspension = await suspensionFor(tx, route, serviceDate);
    const fingerprint = JSON.stringify([capacity, route.driverId, suspension?.id ?? null, trips.map((trip) => [trip.id, trip.userId, trip.isRegular, priorityView(trip).hasPriority])]);
    const key = { routeId_serviceDate: { routeId, serviceDate } };
    const previous = await tx.routeCapacityState.findUnique({ where: key });
    if (previous?.fingerprint === fingerprint) return { route, view, notifications: [] };
    const noPriority = trips.filter((trip) => priorityView(trip).noPriority);
    const normalized = Boolean(previous && previous.capacity > 0 && previous.currentCount >= previous.capacity && !view.full);
    const notifications = [];
    const ended = serviceDate < localDate() || (serviceDate === localDate() && new Date(`${serviceDate}T${route.schedule.time}:00-03:00`) <= new Date());
    if (route.active && !ended && !suspension && (view.full || noPriority.length || normalized)) {
      const admins = await tx.user.findMany({ where: { cityId: route.cityId, role: "admin", status: "active", mustChangePassword: false }, select: { id: true } });
      const passengerIds = view.full || normalized ? trips.map((trip) => trip.userId) : noPriority.map((trip) => trip.userId);
      const recipients = [...new Set([...passengerIds, ...admins.map((admin) => admin.id), ...(route.driverId ? [route.driverId] : [])])];
      const title = view.overcapacity ? "Capacidade do ônibus excedida" : view.full ? "Ônibus com lotação máxima" : normalized ? "Lotação normalizada" : "Passageiro fora da grade — sem prioridade";
      const counter = `${capacity ?? "Capacidade não informada"} lugares / ${trips.length} passageiros`;
      for (const userId of recipients) {
        const ownTrip = trips.find((trip) => trip.userId === userId);
        const manager = admins.some((admin) => admin.id === userId) || route.driverId === userId;
        const priorityText = manager
          ? noPriority.length ? ` Fora da grade, sem prioridade: ${noPriority.map((trip) => trip.user.nome).join(", ")}.` : ""
          : ownTrip && priorityView(ownTrip).hasPriority ? " Sua prioridade de transporte está preservada." : ownTrip && priorityView(ownTrip).noPriority ? " Você está fora da sua grade e permanece sem prioridade, mesmo com vagas disponíveis." : "";
        const link = admins.some((admin) => admin.id === userId) ? `/admin/lotacao?date=${serviceDate}` : route.driverId === userId ? `/motorista/alunos?date=${serviceDate}` : `/aluno?date=${serviceDate}`;
        notifications.push(await tx.notification.create({ data: { userId, title, message: `${route.name} · ${serviceDate} · ${route.schedule.time}: ${counter}.${priorityText} O aviso não cancela nem impede a viagem.`, type: view.full || noPriority.length ? "warning" : "info", link, metadata: { source: "route_capacity", routeId, serviceDate, capacity, currentCount: trips.length, noPriorityUserIds: manager ? noPriority.map((trip) => trip.userId) : ownTrip && priorityView(ownTrip).noPriority ? [userId] : [] } } }));
      }
    }
    await tx.routeCapacityState.upsert({ where: key, create: { routeId, serviceDate, fingerprint, capacity: capacity ?? 0, currentCount: trips.length }, update: { fingerprint, capacity: capacity ?? 0, currentCount: trips.length } });
    return { route, view, notifications };
  }, { maxWait: 10000, timeout: 15000 });
  if (result) {
    for (const notification of result.notifications) await deliverNotification(notification);
    if (result.notifications.length) {
      const event = { routeId, serviceDate, ...result.view };
      emitToCity(result.route.cityId, "route:capacity-alert", event);
      if (result.route.driverId) emitToUser(result.route.driverId, "route:capacity-alert", event);
    }
  }
  return result?.view ?? capacityView(0, null);
}

export async function syncCapacityForDate(serviceDate: string) {
  const [trips, states] = await Promise.all([
    prisma.tripOccurrence.findMany({ where: { serviceDate, routeId: { not: null } }, select: { routeId: true }, distinct: ["routeId"] }),
    prisma.routeCapacityState.findMany({ where: { serviceDate }, select: { routeId: true } }),
  ]);
  for (const routeId of new Set([...trips, ...states].map((item) => item.routeId).filter((id): id is number => id !== null))) await syncRouteCapacity(routeId, serviceDate);
}
