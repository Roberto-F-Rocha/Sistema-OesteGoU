// An existing dated trip retains its departure even if the weekly route changes.
export function datedSchedule(trips: { departureAt: Date; schedule?: unknown }[], fallback: any) {
  const first = trips[0];
  if (!first) return fallback;
  const time = new Intl.DateTimeFormat("en-GB", { timeZone: "America/Fortaleza", hour: "2-digit", minute: "2-digit" }).format(first.departureAt);
  return { ...(first.schedule || fallback), time };
}
