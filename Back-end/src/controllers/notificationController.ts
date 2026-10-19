import { prisma } from "../lib/prisma";
import { emitToUser } from "../lib/socket";

export async function getMyNotifications(req, res) {
  const userId = req.user.id;

  const cursor = req.query.before === undefined ? undefined : Number(req.query.before);
  if (cursor !== undefined && (!Number.isInteger(cursor) || cursor <= 0)) return res.status(400).json({ error: "Página inválida" });
  const [rows, unreadCount] = await prisma.$transaction([
    prisma.notification.findMany({ where: { userId, ...(cursor ? { id: { lt: cursor } } : {}) }, orderBy: { id: "desc" }, take: 101 }),
    prisma.notification.count({ where: { userId, readAt: null } }),
  ]);
  const notifications = rows.slice(0, 100);
  return res.json({ notifications, unreadCount, nextCursor: rows.length > 100 ? notifications[99].id : null });
}

export async function markNotificationAsRead(req, res) {
  const userId = req.user.id;
  const id = Number(req.params.id);

  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: "ID inválido" });
  }

  const notification = await prisma.notification.findFirst({
    where: { id, userId },
  });

  if (!notification) {
    return res.status(404).json({ error: "Notificação não encontrada" });
  }

  const updated = notification.readAt ? notification : await prisma.$transaction(async (tx) => {
    await tx.notification.updateMany({ where: { id, userId, readAt: null }, data: { readAt: new Date() } });
    return tx.notification.findUniqueOrThrow({ where: { id } });
  });

  emitToUser(userId, "notification:read", { id, readAt: updated.readAt });
  return res.json(updated);
}

export async function markAllNotificationsAsRead(req, res) {
  const userId = req.user.id;

  const readAt = new Date();
  const throughId = await prisma.$transaction(async (tx) => {
    const last = await tx.notification.findFirst({ where: { userId }, orderBy: { id: "desc" }, select: { id: true } });
    if (last) await tx.notification.updateMany({ where: { userId, readAt: null, id: { lte: last.id } }, data: { readAt } });
    return last?.id ?? 0;
  });
  emitToUser(userId, "notification:read", { throughId, readAt });
  return res.json({ throughId, readAt });
}
