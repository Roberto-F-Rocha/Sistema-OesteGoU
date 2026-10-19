import { useEffect, useState } from "react";
import { BellRing } from "lucide-react";
import { Button } from "@/components/ui/button";
import { pushSupported, registerPush } from "@/lib/push";
import { api } from "@/lib/api";

export default function PushSettings() {
  const [busy, setBusy] = useState(false);
  const [enabled, setEnabled] = useState(false);
  const [message, setMessage] = useState("");
  const supported = pushSupported();
  const apple = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  useEffect(() => {
    if (!supported) return;
    navigator.serviceWorker.getRegistration().then(async (registration) => {
      setEnabled(Notification.permission === "granted" && Boolean(await registration?.pushManager.getSubscription()));
    }).catch(() => setEnabled(false));
  }, [supported]);
  async function activate() {
    setBusy(true); setMessage("");
    try { setEnabled(Boolean(await registerPush(true))); setMessage("Dispositivo registrado para receber avisos do sistema."); }
    catch (error) { setEnabled(false); setMessage(error instanceof Error ? error.message : "Não foi possível ativar as notificações."); }
    finally { setBusy(false); }
  }
  async function test() {
    setBusy(true); setMessage("");
    try {
      if (!await registerPush(false)) throw new Error("Ative a permissão de notificações antes de testar.");
      await api.post("/push/test");
      setMessage("Aviso de teste criado somente para sua conta. Confira a caixa de entrada e as notificações do dispositivo.");
    } catch (error) {
      const response = error as { response?: { data?: { error?: string } } };
      setMessage(response.response?.data?.error || (error instanceof Error ? error.message : "Não foi possível testar as notificações."));
    } finally { setBusy(false); }
  }
  return <div className="space-y-2">
    <Button type="button" size="sm" variant="outline" className="w-full" disabled={busy || !supported} onClick={activate}>
      <BellRing className="w-4 h-4 mr-2" />{busy ? "Ativando..." : enabled ? "Verificar notificações neste dispositivo" : "Ativar notificações neste dispositivo"}
    </Button>
    {enabled && <Button type="button" size="sm" variant="outline" disabled={busy} onClick={test}>Enviar aviso de teste para mim</Button>}
    <p className="text-xs text-muted-foreground" role="status">{!supported ? apple ? "No iPhone ou iPad, adicione à Tela de Início pelo menu de compartilhamento e abra o app instalado para ativar os avisos. É necessário iOS/iPadOS 16.4 ou posterior e acesso por HTTPS." : "As notificações do dispositivo precisam de um navegador compatível e acesso seguro por HTTPS. Os avisos continuam disponíveis nesta caixa de entrada." : message || (enabled ? "Permissão concedida neste navegador." : "Ative para receber avisos mesmo com o sistema em segundo plano.")}</p>
  </div>;
}
