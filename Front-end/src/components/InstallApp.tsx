import { useState } from "react";
import { CheckCircle2, Download, Smartphone } from "lucide-react";
import { useAppInstall } from "@/contexts/AppInstallContext";
import { Button } from "./ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "./ui/dialog";

export default function InstallApp({ compact = true }: { compact?: boolean }) {
  const { installed, canInstall, registrationError, install } = useAppInstall();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const apple = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  async function activate() {
    setBusy(true); setMessage("");
    try { setMessage(await install() ? "Instalação solicitada. Confira a confirmação do navegador." : "Você pode instalar quando quiser pelo menu do navegador."); }
    catch { setMessage("Não foi possível iniciar a instalação. Use o menu do navegador ou tente novamente."); }
    finally { setBusy(false); }
  }
  return <Dialog>
    <DialogTrigger asChild><Button variant="outline" size={compact ? "icon" : "default"} aria-label={installed ? "Sobre o aplicativo instalado" : "Instalar aplicativo"}><Smartphone aria-hidden="true" />{!compact && (installed ? "Aplicativo instalado" : "Instalar aplicativo")}</Button></DialogTrigger>
    <DialogContent>
      <DialogHeader><DialogTitle>{installed ? "Seu OesteGoU está instalado" : "Leve o OesteGoU com você"}</DialogTitle><DialogDescription>Abra pela tela inicial, acompanhe suas viagens e receba avisos no dispositivo.</DialogDescription></DialogHeader>
      {installed ? <p className="flex items-start gap-3 text-sm"><CheckCircle2 aria-hidden="true" className="h-5 w-5 shrink-0 text-emerald-800 dark:text-emerald-300" />Você está usando o modo de aplicativo. Para receber avisos, ative as notificações no sino.</p> : <>
        {canInstall && <Button onClick={() => void activate()} disabled={busy}><Download aria-hidden="true" />{busy ? "Preparando…" : "Instalar OesteGoU"}</Button>}
        <div className="space-y-4 text-sm leading-relaxed">
          {apple ? <p><strong>No iPhone ou iPad:</strong> abra no Safari, toque no menu de compartilhamento e escolha “Adicionar à Tela de Início”. Mantenha “Abrir como App” ativado, caso apareça.</p> : <>
            <p><strong>No Android:</strong> abra no Chrome ou Edge. Toque no menu do navegador e escolha “Instalar aplicativo” ou “Adicionar à tela inicial”.</p>
            <p><strong>No computador:</strong> use o ícone de instalação na barra de endereço ou a opção “Instalar OesteGoU” no menu do Chrome ou Edge. No Safari do Mac, escolha “Adicionar ao Dock”.</p>
          </>}
          <p>As viagens, os documentos e os registros de embarque precisam de internet. Uma perda de conexão não apaga seu acesso salvo.</p>
          {apple && <p>No iPhone e iPad, abra o app pela tela inicial para ativar as notificações. É necessário iOS/iPadOS 16.4 ou posterior.</p>}
          {!window.isSecureContext && <p role="status">Para instalar e habilitar câmera e notificações, abra o endereço seguro HTTPS do sistema. O endereço local de desenvolvimento só permite esses recursos no próprio computador.</p>}
          {registrationError && <p role="status">Não foi possível preparar o aplicativo neste navegador. Confira sua conexão e as permissões do site, depois abra novamente.</p>}
        </div>
      </>}
      {message && <p role="status" className="text-sm">{message}</p>}
    </DialogContent>
  </Dialog>;
}
