import { prisma } from "../lib/prisma";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { z } from "zod";
import { getIO } from "../lib/socket";
import {
  signAccessToken,
  signRefreshToken,
} from "../services/tokenService";

function getPhotoUrl(photo?: string | null) {
  if (!photo) return null;
  if (photo.startsWith("db:")) {
    const id = photo.replace("db:", "");
    return `/documents/${id}/view`;
  }
  return photo;
}

function normalizeCity(city?: { id: number; name: string; state: string } | null) {
  if (!city) return null;

  return {
    id: city.id,
    name: city.name,
    state: city.state,
  };
}

export async function login(req, res) {
  const parsed = z.object({ email: z.string().trim().toLowerCase().email(), senha: z.string().min(1).max(200) }).safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "E-mail e senha são obrigatórios" });
  }
  const { email, senha } = parsed.data;

  const user = await prisma.user.findUnique({
    where: { email: String(email).toLowerCase() },
    include: { city: true },
  });

  if (!user || !(await bcrypt.compare(senha, user.senha))) {
    return res.status(401).json({ error: "Credenciais inválidas" });
  }

  if (user.status !== "active") {
    return res.status(403).json({
      error: "Usuário não autorizado",
      reason: user.status,
    });
  }

  const accessToken = signAccessToken(user);
  const refreshToken = signRefreshToken(user);

  await prisma.session.create({
    data: {
      userId: user.id,
      refreshToken,
      userAgent: req.headers["user-agent"],
      ipAddress: req.ip || req.socket?.remoteAddress,
      expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
    },
  });

  return res.json({
    accessToken,
    refreshToken,
    user: {
      id: user.id,
      name: user.nome,
      nome: user.nome,
      email: user.email,
      role: user.role,
      status: user.status,
      mustChangePassword: user.mustChangePassword,
      cityId: user.cityId,
      city: normalizeCity(user.city),
      photo: getPhotoUrl(user.photo),
    },
  });
}

export async function me(req, res) {
  const userId = req.user.id;

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      nome: true,
      email: true,
      role: true,
      status: true,
      cityId: true,
      city: true,
      photo: true,
      mustChangePassword: true,
    },
  });

  if (!user) {
    return res.status(404).json({ error: "Usuário não encontrado" });
  }

  return res.json({
    id: user.id,
    name: user.nome,
    nome: user.nome,
    email: user.email,
    role: user.role,
    status: user.status,
    mustChangePassword: user.mustChangePassword,
    cityId: user.cityId,
    city: normalizeCity(user.city),
    photo: getPhotoUrl(user.photo),
  });
}

export async function refresh(req, res) {
  const { refreshToken } = req.body;

  if (!refreshToken) {
    return res.status(401).json({ error: "Sem refresh token" });
  }

  try {
    const secret = process.env.JWT_REFRESH_SECRET;
    if (!secret) throw new Error("JWT_REFRESH_SECRET não definido");

    const payload = jwt.verify(refreshToken, secret) as any;

    const session = await prisma.session.findFirst({
      where: { refreshToken },
      include: { user: true },
    });

    if (!session || session.expiresAt < new Date() || session.userId !== payload.id || (payload.version ?? 0) !== session.user.authVersion) {
      return res.status(401).json({ error: "Sessão inválida ou expirada" });
    }

    if (!session.user || session.user.status !== "active") {
      await prisma.session.deleteMany({ where: { userId: payload.id } });
      return res.status(403).json({ error: "Usuário não autorizado" });
    }

    const accessSecret = process.env.JWT_ACCESS_SECRET;
    if (!accessSecret) throw new Error("JWT_ACCESS_SECRET não definido");

    const newAccessToken = signAccessToken(session.user);

    return res.json({ accessToken: newAccessToken });
  } catch {
    return res.status(401).json({ error: "Refresh inválido" });
  }
}

export async function logout(req, res) {
  const { refreshToken } = req.body;

  if (!refreshToken) {
    return res.status(400).json({ error: "Refresh token é obrigatório" });
  }

  await prisma.session.deleteMany({ where: { refreshToken } });

  return res.status(204).send();
}

export async function changePassword(req, res) {
  const parsed = z.object({ currentPassword: z.string().min(1).max(200), newPassword: z.string().min(8).refine((value) => Buffer.byteLength(value, "utf8") <= 72) }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "A nova senha deve ter pelo menos 8 caracteres e no máximo 72 bytes" });
  const user = await prisma.user.findUnique({ where: { id: req.user.id } });
  if (!await bcrypt.compare(parsed.data.currentPassword, user.senha)) return res.status(400).json({ error: "Senha atual incorreta" });
  if (await bcrypt.compare(parsed.data.newPassword, user.senha)) return res.status(400).json({ error: "Escolha uma senha diferente da atual" });
  const hash = await bcrypt.hash(parsed.data.newPassword, 12);
  await prisma.$transaction(async (tx) => {
    const updated = await tx.user.updateMany({ where: { id: user.id, authVersion: user.authVersion }, data: { senha: hash, mustChangePassword: false, passwordChangedAt: new Date(), authVersion: { increment: 1 } } });
    if (!updated.count) throw new Error("Senha já alterada; entre novamente");
    await tx.session.deleteMany({ where: { userId: user.id } });
  });
  getIO()?.in(`user_${user.id}`).disconnectSockets(true);
  return res.status(204).send();
}
