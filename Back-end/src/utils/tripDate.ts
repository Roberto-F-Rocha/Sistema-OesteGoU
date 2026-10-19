export const TRANSPORT_TIME_ZONE = "America/Fortaleza";
export const WEEK_DAYS = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];

export function localDate(now = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: TRANSPORT_TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(now);
  const get = (type: string) => parts.find((part) => part.type === type)?.value;
  return `${get("year")}-${get("month")}-${get("day")}`;
}

export function validDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T12:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function addDays(date: string, count: number): string {
  const value = new Date(`${date}T12:00:00Z`);
  value.setUTCDate(value.getUTCDate() + count);
  return value.toISOString().slice(0, 10);
}

export function weekDay(date: string): string {
  return WEEK_DAYS[new Date(`${date}T12:00:00Z`).getUTCDay()];
}

export function departureAt(date: string, time: string): Date {
  if (!validDate(date) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) throw new Error("Data ou horário de viagem inválido");
  // Interpret departures in the transport's configured UTC-03 offset.
  return new Date(`${date}T${time}:00-03:00`);
}

export function canChangeTrip(departure: Date, now = new Date()): boolean {
  return departure.getTime() - now.getTime() >= 60 * 60 * 1000;
}
