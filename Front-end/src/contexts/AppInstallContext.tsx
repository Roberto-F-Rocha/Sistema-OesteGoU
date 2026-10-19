import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";

interface InstallPrompt extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}
interface AppInstallState {
  installed: boolean;
  canInstall: boolean;
  updateAvailable: boolean;
  registrationError: boolean;
  install(): Promise<boolean>;
  update(): void;
}
const AppInstallContext = createContext<AppInstallState | null>(null);

export function AppInstallProvider({ children }: { children: ReactNode }) {
  const [installed, setInstalled] = useState(() => window.matchMedia("(display-mode: standalone)").matches || Boolean((navigator as Navigator & { standalone?: boolean }).standalone));
  const [prompt, setPrompt] = useState<InstallPrompt | null>(null);
  const [updateAvailable, setUpdateAvailable] = useState(false);
  const [registrationError, setRegistrationError] = useState(false);
  const registration = useRef<ServiceWorkerRegistration | null>(null);
  const updating = useRef(false);

  useEffect(() => {
    const offer = (event: Event) => { event.preventDefault(); setPrompt(event as InstallPrompt); };
    const done = () => { setInstalled(true); setPrompt(null); };
    const display = window.matchMedia("(display-mode: standalone)");
    const modeChanged = () => setInstalled(display.matches || Boolean((navigator as Navigator & { standalone?: boolean }).standalone));
    window.addEventListener("beforeinstallprompt", offer);
    window.addEventListener("appinstalled", done);
    display.addEventListener("change", modeChanged);
    return () => { window.removeEventListener("beforeinstallprompt", offer); window.removeEventListener("appinstalled", done); display.removeEventListener("change", modeChanged); };
  }, []);

  useEffect(() => {
    if (!("serviceWorker" in navigator) || !window.isSecureContext) return;
    let active = true;
    const workers = new Set<ServiceWorker>();
    const changed = () => {
      if (active && registration.current?.waiting && navigator.serviceWorker.controller) setUpdateAvailable(true);
    };
    const watch = () => {
      const worker = registration.current?.installing;
      if (worker && !workers.has(worker)) { workers.add(worker); worker.addEventListener("statechange", changed); }
    };
    const controlled = () => {
      if (updating.current) window.location.reload();
      else if (active) changed();
    };
    async function register() {
      try {
        const value = await navigator.serviceWorker.register("/sw.js", { updateViaCache: "none" });
        if (!active) return;
        registration.current = value;
        changed(); watch(); value.addEventListener("updatefound", watch);
      } catch { if (active) setRegistrationError(true); }
    }
    const check = () => { if (navigator.onLine && document.visibilityState === "visible") void registration.current?.update().catch(() => undefined); };
    navigator.serviceWorker.addEventListener("controllerchange", controlled);
    window.addEventListener("online", check); document.addEventListener("visibilitychange", check);
    const interval = window.setInterval(check, 60 * 60 * 1000);
    if (document.readyState === "complete") void register();
    else window.addEventListener("load", register, { once: true });
    return () => {
      active = false; window.clearInterval(interval); window.removeEventListener("load", register);
      window.removeEventListener("online", check); document.removeEventListener("visibilitychange", check);
      navigator.serviceWorker.removeEventListener("controllerchange", controlled);
      registration.current?.removeEventListener("updatefound", watch);
      workers.forEach((worker) => worker.removeEventListener("statechange", changed));
    };
  }, []);

  async function install() {
    if (!prompt) return false;
    try { await prompt.prompt(); return (await prompt.userChoice).outcome === "accepted"; }
    finally { setPrompt(null); }
  }
  function update() {
    const waiting = registration.current?.waiting;
    if (!waiting) { window.location.reload(); return; }
    updating.current = true;
    waiting.postMessage({ type: "SKIP_WAITING" });
  }
  return <AppInstallContext.Provider value={{ installed, canInstall: Boolean(prompt), updateAvailable, registrationError, install, update }}>{children}</AppInstallContext.Provider>;
}

export function useAppInstall() {
  const context = useContext(AppInstallContext);
  if (!context) throw new Error("AppInstallProvider não encontrado");
  return context;
}
