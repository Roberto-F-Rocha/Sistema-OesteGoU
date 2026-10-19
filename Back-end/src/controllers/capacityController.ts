import { prisma } from "../lib/prisma";
import { ensureTrips, requestedDate } from "../services/tripService";
import { capacityView } from "../services/capacityService";
import { priorityView } from "../services/priorityService";

export async function getOccupancy(req, res) {
  try {
    const date = requestedDate(req.query.date);
    await ensureTrips(date);
    const cityIds = req.allowedCities ?? [req.user.cityId];
    const routes = await prisma.transportRoute.findMany({ where: { cityId: { in: cityIds }, active: true }, include: { city: true, vehicle: true, schedule: { include: { university: true } }, driver: { select: { id: true, nome: true } }, trips: { where: { serviceDate: date, status: "confirmed", user: { status: "active" } }, include: { user: { select: { id: true, nome: true, accessibilityCategories: true } }, pickupPoint: true } } }, orderBy: { schedule: { time: "asc" } } });
    return res.json(await Promise.all(routes.map(async ({ trips, ...route }) => {
      const run = await prisma.routeRun.findUnique({ where: { routeId_serviceDate: { routeId: route.id, serviceDate: date } }, include: { vehicle: true, driver: { select: { id: true, nome: true } } } });
      const vehicle = run ? run.vehicle : route.vehicle;
      return { ...route, vehicle, driver: run ? run.driver : route.driver, serviceDate: date, ...capacityView(trips.length, vehicle?.capacity ?? null), passengers: trips.map((trip) => ({ id: trip.id, user: { id: trip.user.id, nome: trip.user.nome }, pickupPoint: trip.pickupPoint, ...priorityView(trip) })) };
    })));
  } catch (error) { return res.status(400).json({ error: error instanceof Error ? error.message : "Não foi possível consultar a lotação" }); }
}
