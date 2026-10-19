import { prisma } from "../lib/prisma";
import { validateFile, basicContentScan } from "../middlewares/uploadSecurity";
import { moderateUploadedFile } from "../services/contentModerationService";
import { createAuditLog, getRequestAuditData } from "../utils/audit";
import { localDate } from "../utils/tripDate";
import { notifyCityAdministrators, createNotification } from "../services/notificationService";
import { emitToUser } from "../lib/socket";
import { ensureEnrollmentRequirements } from "./enrollmentController";

const allowedDocumentTypes = ["profile_photo", "enrollment_proof", "driver_license", "general"];

export async function uploadDocument(req, res) {
  try {
    const actor = req.user;
    let user = actor;
    const administrative = req.params.userId !== undefined;
    if (administrative) {
      const id = Number(req.params.userId);
      if (actor.role !== "admin" || !actor.cityId) return res.status(403).json({ error: "Acesso exclusivo da administração do município" });
      if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: "Motorista inválido" });
      const owner = await prisma.user.findFirst({ where: { id, role: "driver", cityId: actor.cityId }, select: { id: true, nome: true, role: true, cityId: true } });
      if (!owner) return res.status(404).json({ error: "Motorista não encontrado no seu município" });
      user = owner;
    }
    const type = req.body?.type || "general";
    if (!administrative && user.role === "driver" && type !== "profile_photo") return res.status(403).json({ error: "Motorista só pode atualizar a própria foto. CNH e documentos gerais são mantidos pela administração." });
    if (user.role !== "driver" && type === "driver_license" || administrative && type === "enrollment_proof") return res.status(400).json({ error: "Tipo de documento incompatível com o usuário" });
    let requirementId = req.body?.enrollmentRequirementId === undefined ? null : Number(req.body.enrollmentRequirementId);
    if (requirementId !== null && (!Number.isInteger(requirementId) || requirementId <= 0)) return res.status(400).json({ error: "Renovação de matrícula inválida" });
    if (type === "enrollment_proof" && user.role === "student" && !requirementId && user.cityId) {
      await ensureEnrollmentRequirements(user.id, user.cityId);
      const latest = await prisma.enrollmentRequirement.findFirst({ where: { userId: user.id, period: { cityId: user.cityId, startsOn: { lte: localDate() } } }, orderBy: [{ period: { startsOn: "desc" } }, { id: "desc" }] });
      if (latest?.status !== "approved") requirementId = latest?.id ?? null;
    }
    if (requirementId) {
      const requirement = await prisma.enrollmentRequirement.findFirst({ where: { id: requirementId, userId: user.id, period: { cityId: user.cityId, startsOn: { lte: localDate() } } } });
      if (type !== "enrollment_proof" || !requirement) return res.status(400).json({ error: "Renovação de matrícula inválida ou ainda não iniciada" });
    }

    if (!allowedDocumentTypes.includes(type)) {
      return res.status(400).json({ error: "Tipo de documento inválido" });
    }

    await validateFile(req.file);
    if (type === "profile_photo" && !req.file.mimetype.startsWith("image/")) return res.status(400).json({ error: "Foto de perfil deve ser uma imagem" });
    basicContentScan(req.file);

    const moderation = await moderateUploadedFile(req.file);

    if (!moderation.approved) {
      await createAuditLog({
        userId: user.id,
        cityId: user.cityId,
        action: "reject",
        entity: "UserDocument",
        description: moderation.reason || "Upload reprovado",
        metadata: { type, provider: moderation.provider },
        ...getRequestAuditData(req, res),
      });

      return res.status(400).json({ error: moderation.reason || "Arquivo reprovado" });
    }

    const doc = await prisma.$transaction(async (tx) => {
    const doc = await tx.userDocument.create({
      data: {
        userId: user.id,
        type,
        fileName: req.file.originalname,
        fileData: new Uint8Array(req.file.buffer),
        enrollmentRequirementId: requirementId,
        mimeType: req.file.mimetype,
        sizeBytes: req.file.size,
        status: type === "profile_photo" || administrative ? "approved" : "pending",
        ...(administrative ? { reviewedById: actor.id, reviewedAt: new Date() } : {}),
        moderationStatus: moderation.provider === "external" ? "approved" : "not_required",
      },
    });

    if (requirementId) await tx.enrollmentRequirement.update({ where: { id: requirementId }, data: { status: "pending" } });

    if (type === "profile_photo") {
      await tx.user.update({
        where: { id: user.id },
        data: { photo: `db:${doc.id}` },
      });
    }
    return doc;
    });
    if (administrative && type === "profile_photo") emitToUser(user.id, "profile:updated", { userId: user.id });

    if (administrative) await createNotification({ userId: user.id, title: "Documento atualizado pela administração", message: type === "driver_license" ? "Uma nova CNH foi cadastrada. O histórico anterior foi mantido." : "Um documento do seu cadastro foi atualizado. O histórico anterior foi mantido.", link: "/motorista/documentos", metadata: { source: "admin_document_upload", documentId: doc.id, senderId: actor.id, senderRole: "admin" } });

    if (doc.status === "pending" && user.cityId) await notifyCityAdministrators(user.cityId, { title: "Documento aguardando análise", message: `${user.nome ?? "Usuário"} enviou um documento para aprovação.`, link: "/admin/documentos", metadata: { source: "document_upload", documentId: doc.id, senderId: user.id, senderRole: user.role } });

    await createAuditLog({
      userId: actor.id,
      cityId: user.cityId,
      action: "create",
      entity: "UserDocument",
      entityId: doc.id,
      description: "Upload de documento (banco)",
      metadata: { type, sizeBytes: req.file.size, ownerId: user.id },
      ...getRequestAuditData(req, res),
    });

    const { fileData, ...metadata } = doc;
    return res.status(201).json(metadata);
  } catch (err) {
    return res.status(400).json({
      error: err instanceof Error ? err.message : "Erro no upload",
    });
  }
}
