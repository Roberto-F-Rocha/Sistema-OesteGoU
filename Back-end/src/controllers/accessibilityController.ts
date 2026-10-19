import { prisma } from "../lib/prisma";
import { accessibilitySchema, hasTransportPriority } from "../services/priorityService";
import { syncCapacityForDate } from "../services/capacityService";
import { localDate } from "../utils/tripDate";
import { createAuditLog, getRequestAuditData } from "../utils/audit";

const fields = { id: true, accessibilityCategories: true, accessibilityNeeds: true } as const;

export async function getMyAccessibility(req, res) {
  const user = await prisma.user.findUnique({ where: { id: req.user.id }, select: fields });
  return res.json({ ...user, hasPriority: hasTransportPriority(user) });
}

export async function updateAccessibility(req, res) {
  const parsed = accessibilitySchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Dados de acessibilidade inválidos", details: parsed.error.flatten() });
  const id = req.user.role === "admin" ? Number(req.params.id) : req.user.id;
  if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: "Aluno inválido" });
  const student = await prisma.user.findUnique({ where: { id }, select: { role: true, cityId: true } });
  // Sensitive registration details belong to the student and their own municipal administration.
  if (!student || student.role !== "student" || (req.user.role === "admin" && student.cityId !== req.user.cityId)) return res.status(404).json({ error: "Aluno não encontrado para sua cidade" });
  const user = await prisma.user.update({ where: { id }, data: { ...parsed.data, accessibilityNeeds: parsed.data.accessibilityCategories.length ? parsed.data.accessibilityNeeds || null : null }, select: fields });
  await createAuditLog({ userId: req.user.id, cityId: req.user.cityId, action: "update", entity: "User", entityId: id, description: "Informações de acessibilidade do aluno atualizadas", ...getRequestAuditData(req, res) });
  // Priority is evaluated from the current profile, so changes apply to already scheduled trips too.
  const dates = await prisma.tripOccurrence.findMany({ where: { userId: id, serviceDate: { gte: localDate() } }, distinct: ["serviceDate"], select: { serviceDate: true } });
  for (const { serviceDate } of dates) await syncCapacityForDate(serviceDate);
  return res.json({ ...user, hasPriority: hasTransportPriority(user) });
}
