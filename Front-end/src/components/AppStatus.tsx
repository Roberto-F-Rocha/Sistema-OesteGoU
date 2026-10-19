import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { RefreshCw, WifiOff } from "lucide-react";
import { useAppInstall } from "@/contexts/AppInstallContext";
import { Button } from "./ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "./ui/dialog";

export default function AppStatus() {
  const { pathname } = useLocation();
  const dashboard = /^\/(aluno|motorista|admin)(\/|$)/.test(pathname);
  const [online, setOnline] = useState(navigator.onLine);
  const { updateAvailable, update } = useAppInstall();
  useEffect(() => {
    const changed = () => setOnline(navigator.onLine);
    window.addEventListener("online", changed); window.addEventListener("offline", changed);
    return () => { window.removeEventListener("online", changed); window.removeEventListener("offline", changed); };
  }, []);
  if (online && !updateAvailable) return null;
  return <div className={`app-status border-b bg-card px-4 py-3 text-sm ${dashboard ? "md:pl-80" : ""}`}>
    {!online ? <p role="status" className="mx-auto flex max-w-7xl items-start gap-2 text-amber-900 dark:text-amber-300"><WifiOff aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0" />Sem conexão. Os dados na tela podem estar desatualizados; alterações e embarques precisam de internet.</p> : <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2"><p role="status">Uma nova versão do aplicativo está disponível.</p><Dialog><DialogTrigger asChild><Button variant="outline" size="sm"><RefreshCw aria-hidden="true" />Atualizar aplicativo</Button></DialogTrigger><DialogContent><DialogHeader><DialogTitle>Atualizar agora?</DialogTitle><DialogDescription>A página será reaberta. Salve ou conclua os formulários antes de continuar.</DialogDescription></DialogHeader><DialogFooter><Button onClick={update}>Atualizar e reabrir</Button></DialogFooter></DialogContent></Dialog></div>}
  </div>;
}
