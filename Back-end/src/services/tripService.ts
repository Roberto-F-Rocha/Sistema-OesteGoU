import { prisma } from "../lib/prisma";
import { priorityView } from "./priorityService";
import { syncCapacityForDate } from "./capacityService";
import { ensureRuns } from "./operationService";
import { canUseRoute } from "./partnershipService";
import { addDays, canChangeTrip, departureAt, localDate, validDate, weekDay } from "../utils/tripDate";

export const tripInclude = {
  boarding: { select: { createdAt: true, method: true } },
  schedule: { include: { university: true } },
  route: { include: { city: true, vehicle: true, driver: { select: { id: true, nome: true } } } },
  pickupPoint: true,
  reservation: { select: { weeklyGroupId: true } },
  user: { select: { id: true, nome: true, email: true, phone: true, institution: true, city: true, accessibilityCategories: true } },
} as const;

export function requestedDate(value: unknown, now = new Date()): string {
  const date = value ?? localDate(now);
  if (!validDate(date)) throw new Error("Informe uma data válida no formato AAAA-MM-DD");
  if (date > addDays(localDate(now), 60)) throw new Error("Consulte viagens até 60 dias à frente");
  return date;
}

const pendingDates = new Map<string, Promise<void>>();
export function ensureTrips(date: string, now = new Date()) {
  const pending = pendingDates.get(date);
  if (pending) return pending;
  const task = buildTrips(date, now).finally(() => { if (pendingDates.get(date) === task) pendingDates.delete(date); });
  pendingDates.set(date, task);
  return task;
}

async function buildTrips(date: string, now: Date) {
  if (!validDate(date)) throw new Error("Data inválida");
  // Never invent attendance history for dates before this feature was enabled.
  if (date < localDate(now)) return;
  await ensureRuns(date);
  await prisma.$transaction(async (tx) => {
    const plans = await tx.reservation.findMany({
      where: {
        dayOfWeek: weekDay(date), status: { in: ["pending", "confirmed"] },
        user: { status: "active" }, schedule: { active: true },
        OR: [{ routeId: null }, { route: { active: true } }],
      },
      include: { schedule: true, user: { select: { cityId: true } }, route: true },
    });
    const existing = await tx.tripOccurrence.findMany({ where: { serviceDate: date }, select: { reservationId: true, routeId: true, scheduleId: true, departureAt: true } });
    const existingIds = new Set(existing.map((trip) => trip.reservationId));
    for (const plan of plans.filter((plan) => !existingIds.has(plan.id))) {
      const previous = plan.routeId ? existing.find((trip) => trip.routeId === plan.routeId) : undefined;
      const effectiveDeparture = previous?.departureAt ?? departureAt(date, plan.schedule.time);
      if (!canChangeTrip(effectiveDeparture, plan.createdAt)) continue;
      if (plan.route && !await canUseRoute(tx, plan.user.cityId, plan.route, date)) continue;
      if (plan.routeId && (await tx.routeRun.findUnique({ where: { routeId_serviceDate: { routeId: plan.routeId, serviceDate: date } } }))?.boardingState === "closed") continue;
      await tx.tripOccurrence.upsert({
        where: { reservationId_serviceDate: { reservationId: plan.id, serviceDate: date } },
        update: {},
        create: { reservationId: plan.id, userId: plan.userId, userCityIdSnapshot: plan.user.cityId, scheduleId: previous?.scheduleId ?? plan.scheduleId, routeId: plan.routeId, pickupPointId: plan.pickupPointId, serviceDate: date, dayOfWeek: weekDay(date), departureAt: effectiveDeparture, status: "confirmed" },
      });
    }
  });
  await syncCapacityForDate(date);
}

export function tripView<T extends { departureAt: Date; schedule: { time: string }; isRegular: boolean; user: { accessibilityCategories?: unknown } }>(trip: T, now = new Date()) {
  const time = new Intl.DateTimeFormat("en-GB", { timeZone: "America/Fortaleza", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(trip.departureAt);
  const { accessibilityCategories, ...user } = trip.user;
  return { ...trip, user, ...priorityView(trip), schedule: { ...trip.schedule, time }, canChange: canChangeTrip(trip.departureAt, now), changeDeadline: new Date(trip.departureAt.getTime() - 60 * 60 * 1000) };
}
