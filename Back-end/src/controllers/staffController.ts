import { randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "../lib/prisma";
import { cpfSchema, phoneSchema } from "../validators/userSchemas";
import { validateFile, basicContentScan } from "../middlewares/uploadSecurity";
import { moderateUploadedFile } from "../services/contentModerationService";
import { createAuditLog, getRequestAuditData } from "../utils/audit";

const staffSchema = z.object({ nome: z.string().trim().min(3).max(120), email: z.string().trim().toLowerCase().email(), cpf: z.preprocess((value) => value || undefined, cpfSchema.optional()), phone: z.preprocess((value) => value || undefined, phoneSchema.optional()) });
const staffFields = { id: true, nome: true, email: true, role: true, status: true, cityId: true, mustChangePassword: true, city: true } as const;

async function checkFile(file: Express.Multer.File, imageOnly: boolean) {
  await validateFile(file); basicContentScan(file);
  const bytes = file.buffer;
  const valid = file.mimetype === "image/png" ? bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
    : file.mimetype === "image/jpeg" ? bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255
    : file.mimetype === "image/webp" ? bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP"
    : !imageOnly && file.mimetype === "application/pdf" && bytes.toString("ascii", 0, 5) === "%PDF-";
  if (!valid || imageOnly && !file.mimetype.startsWith("image/")) throw new Error("Conteúdo do arquivo incompatível com o tipo informado");
  const moderation = await moderateUploadedFile(file);
  if (!moderation.approved) throw new Error(moderation.reason || "Arquivo reprovado na análise");
  return moderation;
}

async function createStaff(req, res, role: "admin" | "driver") {
  if (!req.user.cityId || req.body.cityId && Number(req.body.cityId) !== req.user.cityId) return res.status(403).json({ error: "Cadastre responsáveis somente no seu município" });
  const parsed = staffSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Dados inválidos", details: parsed.error.flatten() });
  const files = (req.files ?? {}) as Record<string, Express.Multer.File[]>;
  const photo = files.photo?.[0]; const license = files.driverLicense?.[0];
  if (role === "driver" && (!photo || !license)) return res.status(400).json({ error: "Foto e CNH são obrigatórias para cadastrar o motorista" });
  let filesValidated = false;
  try {
    const moderation = role === "driver" ? await Promise.all([checkFile(photo, true), checkFile(license, false)]) : [];
    filesValidated = true;
    const temporaryPassword = randomBytes(24).toString("base64url");
    const hash = await bcrypt.hash(temporaryPassword, 12);
    const user = await prisma.$transaction(async (tx) => {
      const account = await tx.user.create({ data: { nome: parsed.data.nome, email: parsed.data.email, cpf: parsed.data.cpf, phone: parsed.data.phone, senha: hash, cityId: req.user.cityId, role, status: "active", mustChangePassword: true } });
      if (role === "driver") {
        for (const [index, file] of [photo, license].entries()) {
          const document = await tx.userDocument.create({ data: { userId: account.id, type: index === 0 ? "profile_photo" : "driver_license", status: "approved", fileName: file.originalname, mimeType: file.mimetype, sizeBytes: file.size, fileData: new Uint8Array(file.buffer), moderationStatus: moderation[index].provider === "external" ? "approved" : "not_required", reviewedById: req.user.id, reviewedAt: new Date() } });
          if (index === 0) await tx.user.update({ where: { id: account.id }, data: { photo: `db:${document.id}` } });
        }
      }
      return tx.user.findUnique({ where: { id: account.id }, select: staffFields });
    });
    await createAuditLog({ userId: req.user.id, cityId: req.user.cityId, action: "create", entity: "User", entityId: user.id, description: role === "admin" ? "Responsável cadastrado no município" : "Motorista cadastrado com foto e CNH", ...getRequestAuditData(req, res) });
    res.set("Cache-Control", "no-store");
    return res.status(201).json({ user, temporaryPassword });
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && error.code === "P2002") return res.status(409).json({ error: "E-mail ou CPF já cadastrado" });
    return res.status(400).json({ error: !filesValidated && error instanceof Error ? error.message : "Não foi possível cadastrar. Verifique os dados e tente novamente." });
  }
}

export const createResponsible = (req, res) => createStaff(req, res, "admin");
export const createDriverWithDocuments = (req, res) => createStaff(req, res, "driver");
export async function listResponsibles(req, res) {
  if (!req.user.cityId) return res.status(403).json({ error: "Administrador sem município" });
  return res.json(await prisma.user.findMany({ where: { role: "admin", cityId: req.user.cityId }, select: staffFields, orderBy: { nome: "asc" } }));
}
