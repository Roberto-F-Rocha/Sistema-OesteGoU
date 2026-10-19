import { createHash, randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import nodemailer from "nodemailer";
import { z } from "zod";
import { prisma } from "../lib/prisma";
import { getIO } from "../lib/socket";
import { accessibilitySchema } from "../services/priorityService";
import { createNotification } from "../services/notificationService";
import { cpfSchema, phoneSchema } from "../validators/userSchemas";
import { createAuditLog, getRequestAuditData } from "../utils/audit";
import { operationHandler } from "./operationController";

const profileFields = { id: true, nome: true, email: true, cpf: true, phone: true, street: true, number: true, neighborhood: true, cep: true, city: true, cityId: true, institution: true, accessibilityCategories: true, accessibilityNeeds: true } as const;
const newPassword = z.string().min(8).refine((value) => Buffer.byteLength(value, "utf8") <= 72, "Senha deve ter no máximo 72 bytes");
const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");
export const getProfile = operationHandler(async (req, res) => res.json(await prisma.user.findUnique({ where: { id: req.user.id }, select: profileFields })));
export const updateProfile = operationHandler(async (req, res) => {
  const input = z.object({ nome: z.string().trim().min(3).max(120), phone: z.union([phoneSchema, z.literal("")]).optional(), street: z.string().trim().max(180).optional(), number: z.string().trim().max(20).optional(), neighborhood: z.string().trim().max(120).optional(), cep: z.string().regex(/^\d{5}-?\d{3}$/).optional() }).strict().parse(req.body);
  const user = await prisma.user.update({ where: { id: req.user.id }, data: input, select: profileFields });
  await createAuditLog({ userId: req.user.id, cityId: req.user.cityId, action: "update", entity: "User", entityId: user.id, description: "Aluno atualizou campos permitidos do perfil", metadata: { fields: Object.keys(input) }, ...getRequestAuditData(req, res) });
  return res.json(user);
});

const protectedChanges = z.object({ email: z.string().trim().toLowerCase().email().optional(), cpf: cpfSchema.optional(), institution: z.string().trim().min(2).max(180).optional() }).strict().refine((value) => Object.keys(value).length > 0, "Informe pelo menos uma alteração");
export const createStudentRequest = operationHandler(async (req, res) => {
  const data = z.discriminatedUnion("kind", [z.object({ kind: z.literal("profile"), proposedData: protectedChanges }), z.object({ kind: z.literal("transfer"), targetCityId: z.number().int().positive() })]).parse(req.body);
  if (data.kind === "transfer" && (data.targetCityId === req.user.cityId || !await prisma.city.findUnique({ where: { id: data.targetCityId } }))) throw new Error("Selecione outro município válido");
  const item = await prisma.$transaction(async (tx) => {
    if (await tx.studentRequest.findFirst({ where: { userId: req.user.id, kind: data.kind, status: "pending" } })) throw new Error("Já existe uma solicitação deste tipo aguardando análise");
    return tx.studentRequest.create({ data: { kind: data.kind, userId: req.user.id, cityId: req.user.cityId, targetCityId: data.kind === "transfer" ? data.targetCityId : null, proposedData: data.kind === "profile" ? data.proposedData : {} } });
  });
  const admins = await prisma.user.findMany({ where: { cityId: item.targetCityId ?? item.cityId, role: "admin", status: "active" }, select: { id: true } });
  for (const admin of admins) await createNotification({ userId: admin.id, title: "Solicitação de aluno", message: `${req.user.nome} solicitou ${item.kind === "transfer" ? "transferência para seu município" : "alteração cadastral"}.`, link: "/admin/solicitacoes", metadata: { source: "student_request", requestId: item.id } });
  return res.status(201).json(item);
});

export const listStudentRequests = operationHandler(async (req, res) => {
  const where = req.user.role === "student" ? { userId: req.user.id } : { OR: [{ kind: "profile", cityId: req.user.cityId }, { kind: "transfer", targetCityId: req.user.cityId }] };
  const requests = await prisma.studentRequest.findMany({ where, include: { user: { select: { id: true, nome: true, institution: true } } }, orderBy: { createdAt: "desc" } });
  const cities = await prisma.city.findMany({ where: { id: { in: [...new Set(requests.flatMap((item) => [item.cityId, item.targetCityId]).filter((id): id is number => Boolean(id)))] } }, select: { id: true, name: true, state: true } });
  return res.json(requests.map((item) => ({ ...item, city: cities.find((city) => city.id === item.cityId), targetCity: cities.find((city) => city.id === item.targetCityId) })));
});

export const reviewStudentRequest = operationHandler(async (req, res) => {
  const data = z.object({ status: z.enum(["approved", "rejected"]), note: z.string().trim().min(3).max(500) }).parse(req.body);
  const result = await prisma.$transaction(async (tx) => {
    const item = await tx.studentRequest.findUnique({ where: { id: Number(req.params.id) }, include: { user: true } });
    if (!item || item.status !== "pending" || (item.kind === "transfer" ? item.targetCityId : item.cityId) !== req.user.cityId) throw new Error("Solicitação não encontrada ou já analisada");
    if (item.user.cityId !== item.cityId) throw new Error("O município do aluno mudou; esta solicitação não pode ser aplicada");
    if (data.status === "approved") {
      if (item.kind === "profile") {
        const changes = protectedChanges.parse(item.proposedData);
        await tx.user.update({ where: { id: item.userId }, data: changes });
      } else {
        await tx.user.update({ where: { id: item.userId }, data: { cityId: item.targetCityId, authVersion: { increment: 1 } } });
        await tx.reservation.updateMany({ where: { userId: item.userId, status: { in: ["pending", "confirmed"] } }, data: { status: "canceled" } });
        await tx.tripOccurrence.updateMany({ where: { userId: item.userId, departureAt: { gt: new Date() }, boarding: { is: null }, status: { in: ["confirmed", "pending"] } }, data: { status: "canceled", changedAt: new Date(), changeReason: "city_transfer" } });
        await tx.session.deleteMany({ where: { userId: item.userId } });
      }
    }
    const claimed = await tx.studentRequest.updateMany({ where: { id: item.id, status: "pending" }, data: { status: data.status, reviewNote: data.note, reviewedById: req.user.id, reviewedAt: new Date() } });
    if (!claimed.count) throw new Error("Solicitação já analisada");
    return item;
  });
  await createNotification({ userId: result.userId, title: "Solicitação analisada", message: `${data.status === "approved" ? "Aprovada" : "Rejeitada"}: ${data.note}${result.kind === "transfer" && data.status === "approved" ? " Entre novamente e configure sua nova grade." : ""}`, link: "/aluno/perfil", metadata: { source: "student_request", requestId: result.id } });
  if (result.kind === "transfer" && data.status === "approved") getIO()?.in(`user_${result.userId}`).disconnectSockets(true);
  await createAuditLog({ userId: req.user.id, cityId: req.user.cityId, action: data.status === "approved" ? "approve" : "reject", entity: "StudentRequest", entityId: result.id, description: "Solicitação cadastral analisada", metadata: { kind: result.kind, studentId: result.userId, fromCityId: result.cityId, targetCityId: result.targetCityId }, ...getRequestAuditData(req, res) });
  return res.json({ ok: true });
});

export const listTransferCities = operationHandler(async (req, res) => res.json(await prisma.city.findMany({ select: { id: true, name: true, state: true }, orderBy: { name: "asc" } })));

export const forgotPassword = operationHandler(async (req, res) => {
  const { email } = z.object({ email: z.string().trim().toLowerCase().email() }).parse(req.body);
  if (!process.env.SMTP_HOST || !process.env.SMTP_FROM) return res.status(503).json({ error: "Recuperação por e-mail ainda não configurada. Solicite uma senha temporária à administração." });
  const user = await prisma.user.findUnique({ where: { email } });
  if (user?.status === "active") {
    const token = randomBytes(32).toString("base64url");
    const reset = await prisma.passwordReset.create({ data: { userId: user.id, tokenHash: hashToken(token), expiresAt: new Date(Date.now() + 30 * 60000) } });
    const transport = nodemailer.createTransport({ host: process.env.SMTP_HOST, port: Number(process.env.SMTP_PORT || 587), secure: process.env.SMTP_SECURE === "true", ...(process.env.SMTP_USER ? { auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASSWORD } } : {}), connectionTimeout: 10000, socketTimeout: 10000, logger: false, debug: false });
    try { await transport.sendMail({ from: process.env.SMTP_FROM, to: user.email, subject: "Recuperar acesso — OesteGoU", text: `Acesse ${(process.env.FRONTEND_URL || "http://localhost:8080").replace(/\/$/, "")}/redefinir-senha#token=${token}\nO link vale por 30 minutos e pode ser usado uma única vez. Se não solicitou, ignore.` }); }
    catch { await prisma.passwordReset.update({ where: { id: reset.id }, data: { usedAt: new Date() } }); return res.status(503).json({ error: "Não foi possível enviar a recuperação. Tente novamente ou procure a administração." }); }
  }
  return res.status(202).json({ message: "Se houver uma conta ativa com esse e-mail, enviaremos as instruções." });
});

export const resetPassword = operationHandler(async (req, res) => {
  const input = z.object({ token: z.string().min(20).max(200), newPassword }).parse(req.body);
  const hash = await bcrypt.hash(input.newPassword, 12);
  const userId = await prisma.$transaction(async (tx) => {
    const reset = await tx.passwordReset.findUnique({ where: { tokenHash: hashToken(input.token) }, include: { user: true } });
    if (!reset || reset.usedAt || reset.expiresAt < new Date() || reset.user.status !== "active") throw new Error("Link inválido ou expirado");
    const used = await tx.passwordReset.updateMany({ where: { id: reset.id, usedAt: null, expiresAt: { gt: new Date() } }, data: { usedAt: new Date() } });
    if (!used.count) throw new Error("Link já utilizado");
    await tx.user.update({ where: { id: reset.userId }, data: { senha: hash, mustChangePassword: false, passwordChangedAt: new Date(), authVersion: { increment: 1 } } });
    await tx.passwordReset.updateMany({ where: { userId: reset.userId, usedAt: null }, data: { usedAt: new Date() } });
    await tx.session.deleteMany({ where: { userId: reset.userId } }); return reset.userId;
  });
  getIO()?.in(`user_${userId}`).disconnectSockets(true); return res.status(204).send();
});

export const adminTemporaryPassword = operationHandler(async (req, res) => {
  const password = randomBytes(24).toString("base64url"); const hash = await bcrypt.hash(password, 12);
  const user = await prisma.$transaction(async (tx) => {
    const user = await tx.user.findFirst({ where: { id: Number(req.params.id), cityId: req.user.cityId, status: "active" } });
    if (!user || user.id === req.user.id) throw new Error("Conta não encontrada; para sua conta, use Alterar senha");
    await tx.user.update({ where: { id: user.id }, data: { senha: hash, mustChangePassword: true, authVersion: { increment: 1 } } });
    await tx.session.deleteMany({ where: { userId: user.id } });
    await tx.passwordReset.updateMany({ where: { userId: user.id, usedAt: null }, data: { usedAt: new Date() } }); return user;
  });
  getIO()?.in(`user_${user.id}`).disconnectSockets(true);
  await createAuditLog({ userId: req.user.id, cityId: req.user.cityId, action: "update", entity: "User", entityId: user.id, description: "Senha temporária gerada pela administração", ...getRequestAuditData(req, res) });
  res.set("Cache-Control", "no-store"); return res.json({ email: user.email, temporaryPassword: password });
});
