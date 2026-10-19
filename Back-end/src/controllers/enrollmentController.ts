import { z } from "zod";
import { prisma } from "../lib/prisma";
import { localDate, validDate } from "../utils/tripDate";
import { createNotification, deliverNotification } from "../services/notificationService";
import { operationHandler } from "./operationController";
import { createAuditLog, getRequestAuditData } from "../utils/audit";

export async function ensureEnrollmentRequirements(userId: number, cityId: number) {
  const periods = await prisma.enrollmentPeriod.findMany({ where: { cityId, startsOn: { lte: localDate() } }, orderBy: { startsOn: "desc" }, take: 1 });
  for (const period of periods) await prisma.enrollmentRequirement.upsert({ where: { periodId_userId: { periodId: period.id, userId } }, create: { periodId: period.id, userId }, update: {} });
}
export const myEnrollments = operationHandler(async (req, res) => {
  await ensureEnrollmentRequirements(req.user.id, req.user.cityId);
  return res.json(await prisma.enrollmentRequirement.findMany({ where: { userId: req.user.id, period: { cityId: req.user.cityId } }, include: { period: true, documents: { select: { id: true, status: true, fileName: true, createdAt: true, moderationReason: true } } }, orderBy: { period: { startsOn: "desc" } } }));
});
export const listEnrollmentPeriods = operationHandler(async (req, res) => { await notifyOverdueEnrollments(); return res.json(await prisma.enrollmentPeriod.findMany({ where: { cityId: req.user.cityId }, include: { requirements: { include: { user: { select: { id: true, nome: true, institution: true, cityId: true } } } } }, orderBy: { startsOn: "desc" } })); });
export const createEnrollmentPeriod = operationHandler(async (req, res) => {
  const input = z.object({ name: z.string().trim().min(3).max(80), startsOn: z.string().refine(validDate), dueOn: z.string().refine(validDate) }).parse(req.body);
  if (input.dueOn < input.startsOn) throw new Error("O prazo deve ser posterior ou igual ao início");
  const period = await prisma.$transaction(async (tx) => {
    if (await tx.enrollmentPeriod.findFirst({ where: { cityId: req.user.cityId, name: input.name } })) throw new Error("Já existe um período com esse nome");
    const item = await tx.enrollmentPeriod.create({ data: { name: input.name, startsOn: input.startsOn, dueOn: input.dueOn, cityId: req.user.cityId } });
    const users = await tx.user.findMany({ where: { cityId: req.user.cityId, role: "student", status: { in: ["active", "pending"] } }, select: { id: true } });
    for (const user of users) await tx.enrollmentRequirement.create({ data: { periodId: item.id, userId: user.id } }); return item;
  });
  const requirements = await prisma.enrollmentRequirement.findMany({ where: { periodId: period.id } });
  for (const item of requirements) await createNotification({ userId: item.userId, title: "Renovação de matrícula", message: `${period.name}: envie o comprovante entre ${period.startsOn} e ${period.dueOn}.`, link: "/aluno/matricula", metadata: { source: "enrollment", periodId: period.id } });
  await createAuditLog({ userId: req.user.id, cityId: req.user.cityId, action: "create", entity: "EnrollmentPeriod", entityId: period.id, description: "Período semestral de renovação aberto", ...getRequestAuditData(req, res) });
  return res.status(201).json(period);
});
export async function notifyOverdueEnrollments() {
  const pending = await prisma.enrollmentRequirement.findMany({ where: { status: { not: "approved" }, overdueNotified: false, period: { dueOn: { lt: localDate() } }, user: { status: "active" } }, include: { period: true, user: { select: { nome: true, cityId: true } } } });
  for (const requirement of pending) {
    if (requirement.user.cityId !== requirement.period.cityId) continue;
    const notifications = await prisma.$transaction(async (tx) => {
      const claimed = await tx.enrollmentRequirement.updateMany({ where: { id: requirement.id, overdueNotified: false, status: { not: "approved" } }, data: { overdueNotified: true } }); if (!claimed.count) return [];
      const admins = await tx.user.findMany({ where: { role: "admin", status: "active", cityId: requirement.period.cityId }, select: { id: true } });
      const list = [];
      for (const userId of [requirement.userId, ...admins.map((admin) => admin.id)]) list.push(await tx.notification.create({ data: { userId, title: "Prazo de matrícula vencido", message: `${requirement.user.nome}: renovação de ${requirement.period.name} pendente. As viagens continuam até decisão administrativa.`, link: userId === requirement.userId ? "/aluno/matricula" : "/admin/matriculas", metadata: { source: "enrollment_overdue", requirementId: requirement.id } } })); return list;
    });
    for (const notification of notifications) await deliverNotification(notification);
  }
}
