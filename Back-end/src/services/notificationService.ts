import { Notification, NotificationType, Prisma } from "@prisma/client";
import { emitToUser } from "../lib/socket";
import { prisma } from "../lib/prisma";
import { sendPushToUser } from "./pushService";

// Call only after a transaction commits. Every channel receives the persisted ID.
export async function deliverNotification(notification: Notification) {
  emitToUser(notification.userId, "notification:new", notification);
  await sendPushToUser(notification.userId, {
    notificationId: notification.id, title: notification.title,
    body: notification.message, url: notification.link || "/",
  }).catch(() => console.warn("Push indisponível; notificação preservada na caixa de entrada.", { notificationId: notification.id }));
}

interface CreateNotificationInput {
  userId: number;
  title: string;
  message: string;
  type?: NotificationType;
  link?: string;
  metadata?: Record<string, unknown>;
}

export async function createNotification({
  userId,
  title,
  message,
  type = NotificationType.info,
  link,
  metadata = {},
}: CreateNotificationInput) {
  if (!link) {
    const recipient = await prisma.user.findUnique({ where: { id: userId }, select: { role: true } });
    link = recipient?.role === "admin" ? "/admin/notificacoes" : recipient?.role === "driver" ? "/motorista/notificacoes" : "/aluno/notificacoes";
  }
  const notification = await prisma.notification.create({
    data: {
      userId,
      title,
      message,
      type,
      link,
      metadata: metadata as Prisma.InputJsonObject,
    },
  });

  await deliverNotification(notification);

  return notification;
}

export async function notifyUsers(
  userIds: number[],
  input: Omit<CreateNotificationInput, "userId">,
) {
  if (!userIds.length) return 0;

  const uniqueUserIds = Array.from(new Set(userIds));
  await Promise.all(uniqueUserIds.map((userId) => createNotification({ ...input, userId })));

  return uniqueUserIds.length;
}

export async function notifyCityAdministrators(cityId: number, input: Omit<CreateNotificationInput, "userId">) {
  const admins = await prisma.user.findMany({ where: { cityId, role: "admin", status: "active" }, select: { id: true } });
  return notifyUsers(admins.map((admin) => admin.id), input);
}
