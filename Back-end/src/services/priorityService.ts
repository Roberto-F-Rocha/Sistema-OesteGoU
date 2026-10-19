import { z } from "zod";

export const accessibilityCategory = z.enum(["pcd", "reduced_mobility", "pregnant", "elderly", "other_accessibility"]);
export const accessibilitySchema = z.object({
  accessibilityCategories: z.array(accessibilityCategory).max(5).transform((values) => [...new Set(values)]),
  accessibilityNeeds: z.string().trim().max(600).nullable().optional(),
});

export function hasTransportPriority(user: { accessibilityCategories?: unknown }) {
  return Array.isArray(user.accessibilityCategories) && user.accessibilityCategories.some((category) => accessibilityCategory.safeParse(category).success);
}

export function priorityView(trip: { isRegular: boolean; user: { accessibilityCategories?: unknown } }) {
  const hasPriority = hasTransportPriority(trip.user);
  return { hasPriority, noPriority: !hasPriority && !trip.isRegular };
}
