import { createContext, ReactNode, useCallback, useContext, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { useNavigate } from "react-router-dom";
import { api } from "@/lib/api";
import { socket } from "@/services/socket";
import { useAuth } from "@/contexts/AuthContext";
import { notificationLink } from "@/lib/notificationLink";

export interface AppNotification {
  id: number;
  title: string;
  message: string;
  type?: "info" | "success" | "warning" | "error";
  readAt?: string | null;
  link?: string | null;
  metadata?: Record<string, unknown> | null;
  createdAt?: string;
}
interface NotificationContextType {
  notifications: AppNotification[]; unreadCount: number; loading: boolean; error: string | null;
  soundEnabled: boolean; hasMore: boolean;
  refreshNotifications: () => Promise<void>; loadMore: () => Promise<void>;
  markAsRead: (id: number) => Promise<void>; markAllAsRead: () => Promise<void>;
  openNotification: (notification: AppNotification) => Promise<void>;
  enableNotificationSound: () => Promise<boolean>; disableNotificationSound: () => void;
  toggleNotificationSound: () => Promise<void>; testNotificationSound: () => Promise<void>;
}
const NotificationContext = createContext<NotificationContextType | null>(null);
const NOTIFICATION_SOUND_SRC = "/sounds/notification-horn.mp3";
let audioUnlocked = false;

function createHornAudio() {
  const audio = new Audio(NOTIFICATION_SOUND_SRC);
  audio.preload = "auto";
  audio.volume = 0.75;
  return audio;
}

async function unlockAudio(audioRef?: HTMLAudioElement | null) {
  try {
    const audio = audioRef ?? createHornAudio();
    audio.muted = true;
    audio.currentTime = 0;
    await audio.play();
    audio.pause();
    audio.currentTime = 0;
    audio.muted = false;
    audioUnlocked = true;
    return true;
  } catch {
    audioUnlocked = false;
    return false;
  }
}

async function playHorn(audioRef?: HTMLAudioElement | null) {
  try {
    const audio = audioRef ?? createHornAudio();
    audio.muted = false;
    audio.volume = 0.75;
    audio.currentTime = 0;
    await audio.play();
    audioUnlocked = true;
  } catch {
    audioUnlocked = false;
  }
}


export function NotificationProvider({ children }: { children: ReactNode }) {
  const { isAuthenticated: authenticated, user } = useAuth();
  const userId = authenticated && !user?.mustChangePassword ? user?.id : undefined;
  const navigate = useNavigate();
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const items = useRef<AppNotification[]>([]);
  const knownIds = useRef(new Set<number>());
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cursor, setCursor] = useState<number | null>(null);
  const [soundEnabled, setSoundEnabled] = useState(() => localStorage.getItem("oestegou_notification_sound") === "enabled");
  const hornAudioRef = useRef<HTMLAudioElement | null>(null);
  const revision = useRef(0);
  const sequence = useRef(0);
  const currentUser = useRef(userId);
  currentUser.current = userId;

  function store(next: AppNotification[]) { items.current = next; setNotifications(next); }
  const refreshNotifications = useCallback(async () => {
    if (!userId) return;
    const request = ++sequence.current; const startRevision = revision.current;
    try {
      const { data } = await api.get("/notifications/my");
      if (currentUser.current !== userId || request !== sequence.current || startRevision !== revision.current) return;
      const next: AppNotification[] = data.notifications ?? [];
      next.forEach((item) => knownIds.current.add(item.id));
      // Keep previously loaded pages when refreshing the first page.
      const oldest = next.at(-1)?.id;
      const older = oldest ? items.current.filter((item) => item.id < oldest) : [];
      store([...next, ...older]);
      setCursor((previous) => older.length ? previous : data.nextCursor ?? null);
      setUnreadCount(data.unreadCount ?? 0); setError(null);
    } catch { if (currentUser.current === userId && request === sequence.current && startRevision === revision.current) setError("Não foi possível atualizar as notificações. Tente novamente."); }
    finally { if (currentUser.current === userId) setLoading(false); }
  }, [userId]);

  useEffect(() => {
    revision.current++; sequence.current++; knownIds.current.clear(); store([]); setUnreadCount(0); setCursor(null); setError(null);
    if (!userId) { setLoading(false); return; }
    setLoading(true); void refreshNotifications();
    const refresh = () => { void refreshNotifications(); };
    const interval = window.setInterval(refresh, 20000);
    socket.on("connect", refresh); window.addEventListener("online", refresh); window.addEventListener("focus", refresh);
    const pushMessage = (event: MessageEvent) => { if (event.data?.type === "notification:push") refresh(); };
    navigator.serviceWorker?.addEventListener("message", pushMessage);
    return () => { window.clearInterval(interval); socket.off("connect", refresh); window.removeEventListener("online", refresh); window.removeEventListener("focus", refresh); navigator.serviceWorker?.removeEventListener("message", pushMessage); };
  }, [userId, refreshNotifications]);

  useEffect(() => {
    hornAudioRef.current = createHornAudio();
    return () => { hornAudioRef.current?.pause(); hornAudioRef.current = null; };
  }, []);

  useEffect(() => {
    if (!userId || !soundEnabled) return;
    const unlock = () => { if (!audioUnlocked) void unlockAudio(hornAudioRef.current); };
    window.addEventListener("pointerdown", unlock); window.addEventListener("keydown", unlock);
    return () => { window.removeEventListener("pointerdown", unlock); window.removeEventListener("keydown", unlock); };
  }, [userId, soundEnabled]);

  async function enableNotificationSound() {
    const unlocked = await unlockAudio(hornAudioRef.current);
    if (unlocked) { localStorage.setItem("oestegou_notification_sound", "enabled"); setSoundEnabled(true); await playHorn(hornAudioRef.current); }
    else toast.error("Som bloqueado. Confira a permissão de áudio do navegador.");
    return unlocked;
  }
  function disableNotificationSound() { localStorage.removeItem("oestegou_notification_sound"); setSoundEnabled(false); }
  async function toggleNotificationSound() { if (soundEnabled) disableNotificationSound(); else await enableNotificationSound(); }
  async function testNotificationSound() { await enableNotificationSound(); }

  const applyRead = useCallback((data: { id?: number; throughId?: number; readAt: string }) => {
    revision.current++;
    let changed = 0;
    const next = items.current.map((item) => {
      if (item.id === data.id || data.throughId !== undefined && item.id <= data.throughId) {
        if (!item.readAt) changed++;
        return { ...item, readAt: item.readAt || data.readAt };
      }
      return item;
    });
    store(next); setUnreadCount((count) => Math.max(0, count - changed));
    // The server count also includes pages not yet loaded.
    void refreshNotifications();
  }, [refreshNotifications]);

  useEffect(() => {
    if (!userId) return;
    function receive(notification: AppNotification) {
      if (!notification.id || knownIds.current.has(notification.id)) return;
      knownIds.current.add(notification.id); revision.current++;
      store([notification, ...items.current]);
      if (!notification.readAt) setUnreadCount((count) => count + 1);
      const self = Number(notification.metadata?.senderId) === userId || notification.metadata?.source === "weekly_plan_created";
      if (soundEnabled && audioUnlocked && !self) void playHorn(hornAudioRef.current);
      toast(notification.title || "Nova notificação", { description: notification.message, action: { label: "Abrir", onClick: () => navigate(notificationLink(notification.link, user?.role)) } });
    }
    socket.on("notification:new", receive); socket.on("notification:read", applyRead);
    return () => { socket.off("notification:new", receive); socket.off("notification:read", applyRead); };
  }, [userId, user?.role, soundEnabled, navigate, applyRead]);

  async function markAsRead(id: number) {
    if (items.current.find((item) => item.id === id)?.readAt) return;
    const { data } = await api.patch(`/notifications/${id}/read`);
    if (currentUser.current === userId) applyRead({ id, readAt: data.readAt });
  }
  async function markAllAsRead() {
    const { data } = await api.patch("/notifications/read-all");
    if (currentUser.current === userId) applyRead(data);
  }
  async function openNotification(notification: AppNotification) {
    try { if (!notification.readAt) await markAsRead(notification.id); }
    catch { toast.error("Não foi possível marcar como lida."); }
    navigate(notificationLink(notification.link, user?.role));
  }
  async function loadMore() {
    if (!cursor || loading) return;
    const startRevision = revision.current;
    try {
      setLoading(true);
      const { data } = await api.get(`/notifications/my?before=${cursor}`);
      if (currentUser.current !== userId || startRevision !== revision.current) return;
      const extra: AppNotification[] = data.notifications.filter((item: AppNotification) => !items.current.some((old) => old.id === item.id));
      extra.forEach((item) => knownIds.current.add(item.id)); store([...items.current, ...extra]);
      setCursor(data.nextCursor ?? null); setUnreadCount(data.unreadCount); setError(null);
    } catch { setError("Não foi possível carregar mais notificações."); }
    finally { setLoading(false); }
  }
  return <NotificationContext.Provider value={{ notifications, unreadCount, loading, error, soundEnabled, hasMore: cursor !== null, refreshNotifications, loadMore, markAsRead, markAllAsRead, openNotification, enableNotificationSound, disableNotificationSound, toggleNotificationSound, testNotificationSound }}>{children}</NotificationContext.Provider>;
}
export function useNotifications() {
  const ctx = useContext(NotificationContext);
  if (!ctx) throw new Error("useNotifications must be used within NotificationProvider");
  return ctx;
}
