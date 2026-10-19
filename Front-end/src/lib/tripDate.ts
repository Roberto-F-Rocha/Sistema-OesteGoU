export function transportDate(date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Fortaleza", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(date);
  const get = (type: string) => parts.find((part) => part.type === type)?.value;
  return `${get("year")}-${get("month")}-${get("day")}`;
}
export function tripShift(time: string): number {
  const hour = Number(time.slice(0, 2));
  return hour >= 18 ? 2 : hour >= 12 ? 1 : 0;
}
export function validTripDate(value: string | null): value is string {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T12:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}
export function isBeforeTripDeadline(date: string, time: string, now = Date.now()): boolean {
  return new Date(`${date}T${time}:00-03:00`).getTime() - now >= 3600000;
}
