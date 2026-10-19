import { Bell, CheckCheck, Volume2, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useNotifications } from "@/contexts/NotificationContext";
import PaginatedContent from "@/components/PaginatedContent";
import DisclosureSection from "@/components/DisclosureSection";
import PushSettings from "./PushSettings";

export default function NotificationInbox() {
  const { notifications, unreadCount, loading, error, soundEnabled, toggleNotificationSound, markAllAsRead, openNotification, hasMore, loadMore, refreshNotifications } = useNotifications();
  return <div className="mx-auto max-w-3xl space-y-5">
    <div className="flex flex-wrap items-center justify-between gap-3"><h1 className="flex items-center gap-2 text-2xl font-semibold"><Bell aria-hidden="true" className="h-6 w-6 text-primary" />Notificações</h1><p aria-live="polite">{unreadCount} não lidas</p></div>
    <div className="flex flex-wrap gap-2">
      <Button size="sm" variant="outline" onClick={() => void refreshNotifications()}><RefreshCw aria-hidden="true" />Atualizar</Button>
      <Button size="sm" variant="outline" disabled={!unreadCount} onClick={() => void markAllAsRead().catch(() => toast.error("Não foi possível marcar todas como lidas."))}><CheckCheck aria-hidden="true" />Marcar todas como lidas</Button>
    </div>
    <DisclosureSection title="Preferências de notificações"><div className="space-y-3"><PushSettings /><Button size="sm" variant="outline" onClick={toggleNotificationSound}><Volume2 aria-hidden="true" />{soundEnabled ? "Desativar buzina" : "Ativar buzina"}</Button><p className="text-xs text-muted-foreground">A buzina funciona com o aplicativo aberto, após sua interação. O som em segundo plano depende das configurações do dispositivo.</p></div></DisclosureSection>
    {error && <p role="alert" className="text-destructive">{error}</p>}
    {!notifications.length && <p className="text-muted-foreground">{loading ? "Carregando…" : "Nenhuma notificação ainda."}</p>}
    <div className="space-y-2"><PaginatedContent label="Notificações" pageSize={10}>
      {notifications.map((item) => <button key={item.id} type="button" onClick={() => void openNotification(item)} className={`w-full space-y-1 rounded-xl border p-4 text-left hover:bg-muted/40 ${item.readAt ? "bg-card" : "border-primary/40 bg-primary/5"}`}>
        <p className="font-semibold">{!item.readAt && <span aria-label="Não lida" className="mr-2 text-primary">●</span>}{item.title}</p><p className="whitespace-pre-wrap text-sm text-muted-foreground">{item.message}</p><p className="text-xs text-muted-foreground">{item.createdAt && new Date(item.createdAt).toLocaleString("pt-BR")}</p>
      </button>)}
    </PaginatedContent></div>
    {hasMore && <Button variant="outline" disabled={loading} onClick={() => void loadMore()}>{loading ? "Carregando…" : "Buscar avisos mais antigos"}</Button>}
  </div>;
}
