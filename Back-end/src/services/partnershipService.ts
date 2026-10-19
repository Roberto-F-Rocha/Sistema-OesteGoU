import { departureAt, localDate } from "../utils/tripDate";

export async function accessibleRouteIds(db, cityId: number, date = localDate()) {
  const instant = departureAt(date, "23:59");
  const agreements = await db.cityAgreement.findMany({ where: { status: "active", OR: [{ requesterCityId: cityId }, { partnerCityId: cityId }] }, include: { shares: { include: { route: true } } } });
  const ids: number[] = [];
  for (const agreement of agreements) {
    if (agreement.startsAt && agreement.startsAt > instant) continue;
    if (!agreement.autoRenew && agreement.endsAt && agreement.endsAt < departureAt(date, "00:00")) continue;
    for (const share of agreement.shares) if (share.route.active && share.route.cityId !== cityId) ids.push(share.routeId);
  }
  return [...new Set(ids)];
}

export async function canUseRoute(db, cityId: number, route, date = localDate()) {
  return route.cityId === cityId || (await accessibleRouteIds(db, cityId, date)).includes(route.id);
}

export async function passengerCityIds(db, route, date = localDate()) {
  const agreements = await db.cityAgreement.findMany({ where: { status: "active", OR: [{ requesterCityId: route.cityId }, { partnerCityId: route.cityId }], shares: { some: { routeId: route.id } } } });
  const ids = [route.cityId];
  for (const agreement of agreements) {
    if (agreement.startsAt && agreement.startsAt > departureAt(date, "23:59")) continue;
    if (!agreement.autoRenew && agreement.endsAt && agreement.endsAt < departureAt(date, "00:00")) continue;
    ids.push(agreement.requesterCityId === route.cityId ? agreement.partnerCityId : agreement.requesterCityId);
  }
  return [...new Set(ids)];
}
