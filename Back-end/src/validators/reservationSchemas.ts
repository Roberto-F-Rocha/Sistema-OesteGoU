import { z } from "zod";

const dayOfWeek = z.enum(["Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado", "Domingo"]);

export const createReservationSchema = z.object({
  scheduleId: z.coerce.number().int().positive(),
  routeId: z.coerce.number().int().positive().optional(),
  pickupPointId: z.coerce.number().int().positive().optional(),
  dayOfWeek,
});

export const createRoundTripReservationSchema = z.object({
  dayOfWeek,
  shift: z.enum(["manha", "tarde", "noite"]),
  going: z.object({
    scheduleId: z.coerce.number().int().positive(),
    routeId: z.coerce.number().int().positive(),
    pickupPointId: z.coerce.number().int().positive().optional(),
  }),
  returning: z.object({
    scheduleId: z.coerce.number().int().positive(),
    routeId: z.coerce.number().int().positive(),
    pickupPointId: z.coerce.number().int().positive().optional(),
  }),
});

export const cancelReservationSchema = z.object({
  id: z.coerce.number().int().positive(),
});
