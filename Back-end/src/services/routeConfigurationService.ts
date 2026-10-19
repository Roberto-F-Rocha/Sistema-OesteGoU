import { prisma } from "../lib/prisma";
import { emitToCity } from "../lib/socket";
import { localDate } from "../utils/tripDate";
import { syncRouteCapacity } from "./capacityService";

export async function routeConfigurationChanged(routeId: number) {
  const route = await prisma.transportRoute.findUnique({ where: { id: routeId } });
  if (!route) return;
  const today = localDate();
  await prisma.routeRun.updateMany({ where: { routeId, serviceDate: { gte: today }, boardingState: "pending", substitutionReason: null }, data: { driverId: route.driverId, vehicleId: route.vehicleId } });
  const dates = await prisma.tripOccurrence.findMany({ where: { routeId, serviceDate: { gte: today } }, select: { serviceDate: true }, distinct: ["serviceDate"] });
  for (const { serviceDate } of dates) await syncRouteCapacity(routeId, serviceDate);
  emitToCity(route.cityId, "route:occupancy-updated", { routeId });
}
