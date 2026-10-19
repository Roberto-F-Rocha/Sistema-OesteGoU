import cron from "node-cron";
import { NotificationType } from "@prisma/client";
import { prisma } from "../lib/prisma";
import { ensureTrips } from "../services/tripService";
import { localDate } from "../utils/tripDate";
import { createNotification } from "../services/notificationService";
import { renewAgreements } from "../controllers/cityAgreementController";
import { notifyOverdueEnrollments } from "../controllers/enrollmentController";
import { suspensionFor } from "../services/operationService";

const TIME_ZONE = "America/Fortaleza";
const DAY_NAMES: Record<string, string> = {
  Monday: "Segunda",
  Tuesday: "Terça",
  Wednesday: "Quarta",
  Thursday: "Quinta",
  Friday: "Sexta",
  Saturday: "Sábado",
  Sunday: "Domingo",
};

function getLocalClock(date = new Date()) {
  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone: TIME_ZONE,
    weekday: "long",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
  const parts = Object.fromEntries(formatter.formatToParts(date).map((part) => [part.type, part.value]));
  return {
    dayOfWeek: DAY_NAMES[parts.weekday] ?? parts.weekday,
    minutes: Number(parts.hour) * 60 + Number(parts.minute),
  };
}

function scheduleMinutes(time?: string | null) {
  if (!time || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return null;
  const [hour, minute] = time.split(":").map(Number);
  return hour * 60 + minute;
}

async function reminderAlreadySent(userId: number, tripId: number, departure: Date) {
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const recent = await prisma.notification.findMany({
    where: {
      userId,
      createdAt: { gte: since },
      title: "Sua viagem está próxima",
    },
    select: { metadata: true },
  });

  return recent.some((notification) => {
    const metadata = notification.metadata;
    return Boolean(
      metadata &&
      typeof metadata === "object" &&
      !Array.isArray(metadata) &&
      Number((metadata as Record<string, unknown>).tripId) === tripId &&
      (metadata as Record<string, unknown>).departureAt === departure.toISOString(),
    );
  });
}

export async function runPushJobs(now = new Date()) {
    try {
      const local = getLocalClock(now);
      const serviceDate = localDate(now);
      await renewAgreements();
      await notifyOverdueEnrollments();
      await ensureTrips(serviceDate, now);

      const reservations = await prisma.tripOccurrence.findMany({
        where: {
          serviceDate,
          user: { status: "active" },
          status: "confirmed",
          dayOfWeek: local.dayOfWeek,
          route: { active: true, schedule: { active: true } },
        },
        include: {
          schedule: true,
          route: { include: { schedule: true } },
        },
      });

      for (const reservation of reservations) {
        if (reservation.route && await suspensionFor(prisma, reservation.route, serviceDate)) continue;
        const schedule = reservation.schedule;
        const departure = scheduleMinutes(schedule?.time);
        if (departure === null) continue;

        const run = reservation.routeId ? await prisma.routeRun.findUnique({ where: { routeId_serviceDate: { routeId: reservation.routeId, serviceDate } } }) : null;
        if (run?.boardingState === "closed") continue;
        const effectiveDeparture = new Date(reservation.departureAt.getTime() + (run?.delayMinutes ?? 0) * 60000);
        const diffMinutes = (effectiveDeparture.getTime() - now.getTime()) / 60000;
        if (diffMinutes <= 0 || diffMinutes > 60) continue;
        if (await reminderAlreadySent(reservation.userId, reservation.id, effectiveDeparture)) continue;

        const link = `/aluno?date=${serviceDate}`;
        const expectedTime = new Intl.DateTimeFormat("pt-BR", { timeZone: TIME_ZONE, hour: "2-digit", minute: "2-digit" }).format(effectiveDeparture);
        const message = `Seu ônibus tem saída prevista às ${expectedTime}${run?.delayMinutes ? ` (${run.delayMinutes} minutos de atraso)` : ""}. Falta no máximo uma hora.`;

        await createNotification({
          userId: reservation.userId,
          title: "Sua viagem está próxima",
          message,
          type: NotificationType.warning,
          link,
          metadata: {
            source: "trip_reminder",
            tripId: reservation.id,
            departureAt: effectiveDeparture.toISOString(),
            serviceDate,
            reservationId: reservation.id,
            routeId: reservation.routeId,
            scheduleId: reservation.scheduleId,
            dayOfWeek: reservation.dayOfWeek,
            departureTime: schedule?.time,
          },
        });

        await prisma.analyticsEvent.create({
          data: {
            userId: reservation.userId,
            event: "push.trip_reminder",
            metadata: {
              reservationId: reservation.id,
              routeId: reservation.routeId,
              dayOfWeek: reservation.dayOfWeek,
            },
          },
        }).catch(() => undefined);
      }
    } catch (error) {
      console.error("Erro no cron de lembrete de viagem", error);
    }
}

export function startPushJobs() {
  let running = false;
  const run = async () => {
    if (running) return;
    running = true;
    try { await runPushJobs(); } finally { running = false; }
  };
  cron.schedule("*/5 * * * *", run, { timezone: TIME_ZONE });
  // Catch up after a server restart instead of waiting for the next interval.
  void run();
}
