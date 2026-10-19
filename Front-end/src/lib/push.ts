import { api } from "@/lib/api";
let pushSession = 0;

function urlBase64ToUint8Array(base64String: string) {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);

  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }

  return outputArray;
}

export function pushSupported() {
  return window.isSecureContext && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
}

export async function registerPush(requestPermission = false) {
  const session = pushSession;
  if (!pushSupported()) throw new Error("Push requer HTTPS ou localhost e um navegador compatível.");
  // Browsers require the permission prompt to originate in an explicit user action.
  const permission = requestPermission && Notification.permission === "default" ? await Notification.requestPermission() : Notification.permission;
  if (permission !== "granted") {
    if (requestPermission) throw new Error(permission === "denied" ? "Notificações bloqueadas. Libere a permissão nas configurações deste site." : "Permissão de notificações não concedida.");
    return false;
  }
  const { data } = await api.get("/push/config");
  if (!data.configured || !data.publicKey) throw new Error("Push não configurado no servidor.");
  // Read the key from the server to prevent stale frontend keys after a VAPID rotation.
  const key = urlBase64ToUint8Array(data.publicKey);
  const registration = await Promise.race([
    navigator.serviceWorker.ready,
    new Promise<never>((_, reject) => window.setTimeout(() => reject(new Error("Aguarde a ativação do serviço de notificações e tente novamente.")), 10000)),
  ]);

  let subscription = await registration.pushManager.getSubscription();
  const oldKey = subscription?.options.applicationServerKey;
  if (subscription && (subscription.expirationTime !== null && subscription.expirationTime <= Date.now() || oldKey && (oldKey.byteLength !== key.length || new Uint8Array(oldKey).some((value, index) => value !== key[index])))) {
    await api.delete("/push/unsubscribe", { data: { endpoint: subscription.endpoint } });
    await subscription.unsubscribe(); subscription = null;
  }

  if (!subscription) {
    subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: key,
    });
  }
  if (session !== pushSession || !localStorage.getItem("oestegou:accessToken")) { await subscription.unsubscribe(); return false; }
  await api.post("/push/subscribe", subscription.toJSON());
  if (session !== pushSession) { await subscription.unsubscribe(); return false; }
  return true;
}

export async function unregisterPush(detachRemote = true) {
  pushSession++;
  if (!("serviceWorker" in navigator)) return;
  const registration = await navigator.serviceWorker.getRegistration();
  const subscription = await registration?.pushManager.getSubscription();
  try {
    if (subscription) {
      try { if (detachRemote) await api.delete("/push/unsubscribe", { data: { endpoint: subscription.endpoint } }); }
      finally { await subscription.unsubscribe(); }
    }
  } finally {
    const notifications = await registration?.getNotifications();
    notifications?.forEach((notification) => notification.close());
  }
}
