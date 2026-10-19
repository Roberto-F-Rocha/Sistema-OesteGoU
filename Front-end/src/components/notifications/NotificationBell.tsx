import { useState } from "react";
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { useNavigate } from "react-router-dom";
import { Bell, CheckCheck, Loader2, Volume2, VolumeX, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/contexts/AuthContext";
import { AppNotification, useNotifications } from "@/contexts/NotificationContext";
import { cn } from "@/lib/utils";
import PushSettings from "./PushSettings";
import { notificationHome, notificationLink } from "@/lib/notificationLink";

export default function NotificationBell() {
  const { toast } = useToast();
  const { user } = useAuth();
  const { notifications, unreadCount, loading, error, soundEnabled, refreshNotifications, markAsRead, markAllAsRead, toggleNotificationSound } = useNotifications();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  async function handleMarkAllAsRead() {
    try { await markAllAsRead(); } catch { toast({ title: "Erro", description: "Não foi possível marcar todas como lidas.", variant: "destructive" }); }
  }

  async function handleToggleSound(event: React.MouseEvent) {
    event.stopPropagation();
    await toggleNotificationSound();
  }

  async function openNotification(notification: AppNotification) {
    try { if (!notification.readAt && notification.id) await markAsRead(notification.id); } catch { toast({ title: "Erro", description: "Não foi possível marcar como lida.", variant: "destructive" }); }
    setOpen(false);
    navigate(notificationLink(notification.link, user?.role));
  }

  function goToNotifications() {
    setOpen(false);
    navigate(notificationHome(user?.role));
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><button type="button" className="relative inline-flex h-10 w-10 items-center justify-center rounded-2xl border border-border bg-card text-foreground shadow-sm hover:bg-muted active:scale-95 transition-all" aria-label="Abrir notificações">
        <Bell className={cn("w-4 h-4", unreadCount > 0 && "text-primary")} />
        {unreadCount > 0 && <span className="absolute -right-1 -top-1 min-w-5 h-5 rounded-full bg-destructive text-destructive-foreground text-xs font-bold flex items-center justify-center px-1 ring-2 ring-background animate-pulse">{unreadCount > 9 ? "9+" : unreadCount}</span>}
      </button></DialogTrigger>

      <DialogContent hideClose aria-describedby={undefined} className="left-1/2 top-auto bottom-4 max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-md translate-y-0 gap-0 overflow-hidden rounded-2xl p-0 md:bottom-auto md:left-auto md:right-6 md:top-20 md:translate-x-0">
        <DialogTitle className="sr-only">Notificações</DialogTitle>
              <div className="mx-auto mt-2 h-1.5 w-12 rounded-full bg-muted-foreground/25 md:hidden" />
              <div className="p-4 border-b border-border flex items-center justify-between gap-3">
                <button type="button" onClick={goToNotifications} className="text-left min-w-0">
                  <p className="font-heading font-semibold text-foreground hover:text-primary transition-colors">Notificações</p>
                  <p className="text-xs text-muted-foreground">{unreadCount > 0 ? `${unreadCount} não lida${unreadCount > 1 ? "s" : ""}` : "Tudo lido"}</p>
                </button>
                <div className="flex items-center gap-1.5">
                  {unreadCount > 0 && <Button variant="ghost" size="sm" onClick={handleMarkAllAsRead} className="rounded-full"><CheckCheck className="w-4 h-4 mr-1" /> Ler todas</Button>}
                  <Button variant="ghost" size="icon" onClick={() => setOpen(false)} className="rounded-full h-9 w-9" aria-label="Fechar notificações"><X className="w-4 h-4" /></Button>
                </div>
              </div>
              <div className="p-3 border-b border-border bg-muted/30">
                <PushSettings />
                <Button type="button" variant={soundEnabled ? "outline" : "default"} size="sm" onClick={handleToggleSound} className="w-full justify-center rounded-xl">
                  {soundEnabled ? <Volume2 className="w-4 h-4 mr-2" /> : <VolumeX className="w-4 h-4 mr-2" />}
                  {soundEnabled ? "Desativar som" : "Ativar som"}
                </Button>
              </div>
              <div className="max-h-[70vh] overflow-y-auto pb-[env(safe-area-inset-bottom)] md:max-h-[min(24rem,45dvh)]">
                {error && <div className="p-3 text-sm text-destructive" role="alert">{error}<Button variant="ghost" size="sm" onClick={() => void refreshNotifications()}>Tentar novamente</Button></div>}
                {loading ? <div className="p-8 text-center text-sm flex items-center justify-center gap-2 text-muted-foreground"><Loader2 className="w-4 h-4 animate-spin" /> Carregando...</div> : notifications.length === 0 ? <div className="p-8 text-center text-sm text-muted-foreground">Nenhuma notificação ainda.</div> : notifications.slice(0, 8).map((notification) => {
                  const unread = !notification.readAt;
                  return <button key={notification.id} type="button" onClick={() => openNotification(notification)} className={cn("w-full text-left px-4 py-3 border-b border-border last:border-b-0 active:bg-muted/70 hover:bg-muted/50 transition-colors", unread && "bg-primary/[0.04]")}><div className="flex items-start gap-3"><div className={cn("mt-1 h-2.5 w-2.5 rounded-full shrink-0", unread ? "bg-primary" : "bg-muted")} /><div className="min-w-0 flex-1"><p className="font-medium text-sm text-foreground leading-snug">{notification.title}</p><p className="text-xs text-muted-foreground mt-1 line-clamp-2">{notification.message}</p><p className="text-xs text-muted-foreground mt-1">{notification.createdAt ? new Date(notification.createdAt).toLocaleString("pt-BR") : ""}</p></div></div></button>;
                })}
              </div>
      </DialogContent>
    </Dialog>
  );
}
