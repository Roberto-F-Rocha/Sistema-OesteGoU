import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { MotionConfig } from "framer-motion";

interface Preferences { fontSize: "normal" | "large" | "larger"; contrast: boolean; reducedMotion: boolean; theme: "light" | "dark" | "system"; }
const defaults: Preferences = { fontSize: "normal", contrast: false, reducedMotion: false, theme: "system" };
function readPreferences(): Preferences {
  try {
    const saved = JSON.parse(localStorage.getItem("oestegou:appearance") ?? "null");
    return saved ? { fontSize: ["normal", "large", "larger"].includes(saved.fontSize) ? saved.fontSize : "normal", contrast: saved.contrast === true, reducedMotion: saved.reducedMotion === true, theme: ["light", "dark", "system"].includes(saved.theme) ? saved.theme : "system" } : defaults;
  } catch { return defaults; }
}
const Context = createContext<{ preferences: Preferences; resolvedTheme: "light" | "dark"; update: (patch: Partial<Preferences>) => void; reset: () => void } | null>(null);
export function AppearanceProvider({ children }: { children: ReactNode }) {
  const [preferences, setPreferences] = useState<Preferences>(readPreferences);
  const [systemDark, setSystemDark] = useState(() => window.matchMedia("(prefers-color-scheme: dark)").matches);
  const resolvedTheme = preferences.theme === "system" ? systemDark ? "dark" : "light" : preferences.theme;
  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const change = () => setSystemDark(media.matches);
    const stored = (event: StorageEvent) => { if (event.key === "oestegou:appearance" || event.key === null) setPreferences(readPreferences()); };
    media.addEventListener("change", change); window.addEventListener("storage", stored);
    return () => { media.removeEventListener("change", change); window.removeEventListener("storage", stored); };
  }, []);
  useEffect(() => {
    document.documentElement.style.fontSize = { normal: "16px", large: "18px", larger: "20px" }[preferences.fontSize];
    document.documentElement.classList.toggle("contrast-more", preferences.contrast);
    document.documentElement.classList.toggle("reduce-motion", preferences.reducedMotion);
    document.documentElement.classList.toggle("dark", resolvedTheme === "dark");
    document.documentElement.style.colorScheme = resolvedTheme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", resolvedTheme === "dark" ? "#0d1424" : "#172554");
    try { localStorage.setItem("oestegou:appearance", JSON.stringify(preferences)); } catch { /* Preferences remain usable without storage. */ }
  }, [preferences, resolvedTheme]);
  return <Context.Provider value={{ preferences, resolvedTheme, update: (patch) => setPreferences((current) => ({ ...current, ...patch })), reset: () => setPreferences(defaults) }}><MotionConfig reducedMotion={preferences.reducedMotion ? "always" : "user"}>{children}</MotionConfig></Context.Provider>;
}
export function useAppearance() { const value = useContext(Context); if (!value) throw new Error("AppearanceProvider ausente"); return value; }
