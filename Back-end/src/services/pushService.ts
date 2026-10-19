import webpush from "web-push";
import { prisma } from "../lib/prisma";

export function pushConfigured() {
  return Boolean(process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY);
}

export async function sendPushToUser(userId: number, payload: { title: string; body: string; url: string; notificationId: number }) {
  if (!pushConfigured()) return;
  webpush.setVapidDetails(process.env.VAPID_SUBJECT || "mailto:suporte@oestegou.com.br", process.env.VAPID_PUBLIC_KEY!, process.env.VAPID_PRIVATE_KEY!);
  const subs = await prisma.pushSubscription.findMany({ where: { userId } });

  await Promise.all(
    subs.map(async (sub) => {
      try {
        await webpush.sendNotification(
          {
            endpoint: sub.endpoint,
            keys: {
              p256dh: sub.p256dh,
              auth: sub.auth,
            },
          },
          JSON.stringify(payload),
          { TTL: 3600, timeout: 5000 }
        );
      } catch (err) {
        const status = Number((err as { statusCode?: number }).statusCode) || null;
        if (status === 404 || status === 410) await prisma.pushSubscription.deleteMany({ where: { id: sub.id, endpoint: sub.endpoint, userId } });
        // Subscription keys, endpoint and provider response can contain private data.
        else console.warn("Falha no serviço de push; aviso disponível no sistema.", { notificationId: payload.notificationId, status });
      }
    })
  );
}
