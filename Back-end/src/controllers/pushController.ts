import { prisma } from "../lib/prisma";
import { z } from "zod";
import { pushConfigured } from "../services/pushService";
import { createNotification } from "../services/notificationService";

export async function testMyPush(req, res) {
  const recent = await prisma.notification.findFirst({ where: { userId: req.user.id, title: "Teste de notificações", createdAt: { gte: new Date(Date.now() - 60000) } } });
  if (recent) return res.status(429).json({ error: "Aguarde um minuto antes de repetir o teste." });
  const notification = await createNotification({ userId: req.user.id, title: "Teste de notificações", message: "Este aviso de teste foi enviado somente para sua conta. Confira a caixa de entrada e as notificações deste dispositivo.", metadata: { source: "push_test" } });
  return res.status(201).json({ notificationId: notification.id });
}

export async function pushConfiguration(_req, res) {
  return res.json({ configured: pushConfigured(), publicKey: pushConfigured() ? process.env.VAPID_PUBLIC_KEY : null });
}

export async function subscribePush(req, res) {
  const userId = req.user.id;
  const parsed = z.object({ endpoint: z.string().url().max(4096).refine((value) => new URL(value).protocol === "https:"), keys: z.object({ p256dh: z.string().regex(/^[A-Za-z0-9_-]{87}=?$/), auth: z.string().regex(/^[A-Za-z0-9_-]{22}={0,2}$/) }) }).safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Subscription inválida" });
  }
  if (!pushConfigured()) return res.status(503).json({ error: "Push não configurado no servidor" });
  const { endpoint, keys } = parsed.data;

  await prisma.pushSubscription.upsert({
    where: { endpoint },
    update: {
      userId,
      p256dh: keys.p256dh,
      auth: keys.auth,
    },
    create: {
      userId,
      endpoint,
      p256dh: keys.p256dh,
      auth: keys.auth,
    },
  });

  return res.status(201).json({ message: "Dispositivo registrado para push" });
}

export async function unsubscribePush(req, res) {
  const userId = req.user.id;
  const { endpoint } = req.body;

  if (!endpoint) {
    return res.status(400).json({ error: "Endpoint obrigatório" });
  }

  await prisma.pushSubscription.deleteMany({
    where: {
      userId,
      endpoint,
    },
  });

  return res.status(204).send();
}
