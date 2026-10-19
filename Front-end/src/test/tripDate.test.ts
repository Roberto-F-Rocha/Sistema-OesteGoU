import { describe, expect, it } from "vitest";
import { isBeforeTripDeadline, transportDate, tripShift, validTripDate } from "../lib/tripDate";

describe("datas e prazo das viagens", () => {
  it("rejeita datas inválidas nos links de notificações", () => {
    expect(validTripDate("2026-02-30")).toBe(false);
    expect(validTripDate("2028-02-29")).toBe(true);
    expect(validTripDate(null)).toBe(false);
  });
  it("usa o dia do RN quando o UTC já mudou de dia", () => {
    expect(transportDate(new Date("2026-10-18T02:30:00Z"))).toBe("2026-10-17");
  });
  it("permite alteração exatamente uma hora antes e bloqueia após o limite", () => {
    const limit = new Date("2026-10-18T10:00:00Z").getTime();
    expect(isBeforeTripDeadline("2026-10-18", "08:00", limit)).toBe(true);
    expect(isBeforeTripDeadline("2026-10-18", "08:00", limit + 1)).toBe(false);
    expect(isBeforeTripDeadline("2026-10-18", "08:00", limit + 3600000)).toBe(false);
  });
  it("separa os turnos nos limites de meio-dia e 18 horas", () => {
    expect(tripShift("11:59")).toBe(0);
    expect(tripShift("12:00")).toBe(1);
    expect(tripShift("17:59")).toBe(1);
    expect(tripShift("18:00")).toBe(2);
  });
});
