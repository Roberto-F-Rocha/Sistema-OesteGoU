import { prisma } from "../lib/prisma";
import { priorityView } from "../services/priorityService";
import { capacityView } from "../services/capacityService";
import { runUnavailableReason, suspensionFor } from "../services/operationService";
import { ensureTrips, requestedDate } from "../services/tripService";
import { datedSchedule } from "../utils/datedSchedule";

export async function getDriverRoutes(req, res) {
  let date: string;
  try { date = requestedDate(req.query.date); await ensureTrips(date); }
  catch (error) { return res.status(400).json({ error: error instanceof Error ? error.message : "Data inválida" }); }
  const user = req.user;

  if (user?.role !== "driver") {
    return res.status(403).json({ error: "Acesso permitido apenas para motoristas" });
  }

  if (!user.cityId) {
    return res.status(403).json({ error: "Usuário sem cidade definida" });
  }

  const runs = await prisma.routeRun.findMany({ where: { serviceDate: date, driverId: user.id }, include: { vehicle: true, driver: { select: { id: true, nome: true, status: true, mustChangePassword: true } } } });
  const routes = await prisma.transportRoute.findMany({
    where: {
      cityId: user.cityId,
      id: { in: runs.map((run) => run.routeId) },
    },
    include: {
      city: true,
      schedule: { include: { university: true } },
      vehicle: true,
      driver: {
        select: {
          id: true,
          nome: true,
          email: true,
          phone: true,
        },
      },
      points: {
        include: { pickupPoint: true },
        orderBy: { order: "asc" },
      },
      trips: {
        where: { serviceDate: date, user: { status: "active" } },
        include: {
          user: {
            select: {
              id: true,
              nome: true,
              email: true,
              phone: true,
              institution: true,
              accessibilityCategories: true,
              accessibilityNeeds: true,
              city: true,
            },
          },
          pickupPoint: true,
          schedule: { include: { university: true } },
        },
        orderBy: [{ dayOfWeek: "asc" }, { createdAt: "asc" }],
      },
    },
    orderBy: { createdAt: "desc" },
  });

  return res.json(await Promise.all(routes.map(async ({ trips, ...route }) => { const run = runs.find((item) => item.routeId === route.id); return { ...route, schedule: datedSchedule(trips, route.schedule), driver: run.driver, vehicle: run.vehicle, serviceDate: date, operation: { id: run.id, boardingState: run.boardingState, suspended: Boolean(await suspensionFor(prisma, route, date)), unavailable: Boolean(runUnavailableReason({ ...run, route })), unavailableReason: runUnavailableReason({ ...run, route }) }, ...capacityView(trips.filter((trip) => trip.status === "confirmed").length, run.vehicle?.capacity ?? null), reservations: trips.map((trip) => { const { accessibilityCategories, ...user } = trip.user; return { ...trip, user, ...priorityView(trip) }; }) }; })));
}

export async function notifyDriverPendingStudents(req, res) {
  return res.status(409).json({ error: "A presença é automática; não é necessário cobrar confirmação dos alunos." });
}
