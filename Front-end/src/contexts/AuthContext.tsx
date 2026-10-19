import { createContext, useContext, useState, ReactNode, useEffect } from "react";
import { api } from "@/lib/api";
import { registerPush, unregisterPush } from "@/lib/push";
import { socket, connectSocket, disconnectSocket, refreshSocketToken } from "@/services/socket";
import { useQueryClient } from "@tanstack/react-query";
import PublicLayout from "@/components/PublicLayout";
import { Button } from "@/components/ui/button";

export type UserRole = "admin" | "student" | "driver";

interface City { id: number; name: string; state: string; }
interface User { mustChangePassword?: boolean; id: number; name: string; nome?: string; email: string; role: UserRole; status?: string; cityId?: number | null; city?: City | null; photo?: string | null; }
interface AuthContextType { user: User | null; login: (email: string, password: string, role: UserRole) => Promise<{ success: boolean; error?: string }>; logout: (remote?: boolean) => Promise<void>; refreshUser: () => Promise<void>; isAuthenticated: boolean; isLoading: boolean; }

const AuthContext = createContext<AuthContextType | null>(null);

function normalizeUser(data: any): User { return { ...data, name: data?.name ?? data?.nome ?? "Usuário", nome: data?.nome ?? data?.name ?? "Usuário", photo: data?.photo ?? null }; }
function clearAuthStorage() { localStorage.removeItem("oestegou:accessToken"); localStorage.removeItem("oestegou:refreshToken"); localStorage.removeItem("oestegou:user"); }

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [sessionUnavailable, setSessionUnavailable] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const update = () => { if (localStorage.getItem("oestegou:accessToken")) void refreshUser().catch(() => undefined); };
    socket.on("profile:updated", update);
    return () => { socket.off("profile:updated", update); };
  }, []);

  async function refreshUser() {
    const { data } = await api.get("/auth/me");
    const normalized = normalizeUser(data);
    setUser(normalized);
    localStorage.setItem("oestegou:user", JSON.stringify(normalized));
    refreshSocketToken();
    if (!normalized.mustChangePassword) { connectSocket(); void registerPush().catch(() => undefined); }
  }

  useEffect(() => {
    let active = true;
    const loadUser = async () => {
      const token = localStorage.getItem("oestegou:accessToken");
      const session = localStorage.getItem("oestegou:refreshToken");
      if (!token) { setIsLoading(false); return; }
      setIsLoading(true);
      try {
        const { data } = await api.get("/auth/me");
        if (!active || session !== localStorage.getItem("oestegou:refreshToken") || !localStorage.getItem("oestegou:accessToken")) return;
        const normalized = normalizeUser(data); setUser(normalized); setSessionUnavailable(false);
        localStorage.setItem("oestegou:user", JSON.stringify(normalized));
        if (!normalized.mustChangePassword) { connectSocket(); void registerPush().catch(() => undefined); }
      } catch (cause) {
        if (!active) return;
        const status = (cause as { response?: { status?: number } }).response?.status;
        if (status === 401 || status === 403) { clearAuthStorage(); disconnectSocket(); setUser(null); setSessionUnavailable(false); }
        else setSessionUnavailable(true);
      } finally { if (active) setIsLoading(false); }
    };
    loadUser();
    return () => { active = false; };
  }, [attempt]);
  useEffect(() => {
    if (!sessionUnavailable) return;
    const retry = () => setAttempt((value) => value + 1);
    window.addEventListener("online", retry);
    return () => window.removeEventListener("online", retry);
  }, [sessionUnavailable]);

  const login = async (email: string, password: string, role: UserRole): Promise<{ success: boolean; error?: string }> => {
    try {
      const { data } = await api.post("/auth/login", { email: email.trim().toLowerCase(), senha: password });
      const normalizedUser = normalizeUser(data.user);
      if (normalizedUser.role !== role) return { success: false, error: "O tipo de acesso escolhido não corresponde à sua conta." };
      if (normalizedUser.status && normalizedUser.status !== "active") return { success: false, error: "Seu acesso ainda não está liberado. Procure a administração." };
      localStorage.setItem("oestegou:accessToken", data.accessToken);
      localStorage.setItem("oestegou:refreshToken", data.refreshToken);
      localStorage.setItem("oestegou:user", JSON.stringify(normalizedUser));
      await queryClient.cancelQueries(); queryClient.clear();
      setUser(normalizedUser);
      if (!normalizedUser.mustChangePassword) { connectSocket(); void registerPush().catch(() => undefined); }
      return { success: true };
    } catch (cause) {
      const error = cause as { response?: { status?: number; data?: { reason?: string } } };
      const status = error.response?.status;
      const reason = error.response?.data?.reason;
      return { success: false, error: !error.response ? "Não foi possível conectar ao servidor. Tente novamente." : status === 429 ? "Muitas tentativas. Aguarde antes de tentar novamente." : status === 403 && reason === "pending" ? "Seu cadastro aguarda a aprovação do comprovante de matrícula." : status === 403 ? "Acesso desativado ou bloqueado. Procure a administração." : status === 401 ? "E-mail ou senha incorretos." : "O servidor está indisponível. Tente novamente em instantes." };
    }
  };

  const logout = async (remote = true) => {
    const refreshToken = localStorage.getItem("oestegou:refreshToken");
    setUser(null); disconnectSocket(); await queryClient.cancelQueries(); queryClient.clear();
    await unregisterPush().catch(() => undefined);
    try { if (remote && refreshToken) await api.post("/auth/logout", { refreshToken }); }
    catch { /* remove sessão local mesmo se API falhar */ }
    finally { clearAuthStorage(); disconnectSocket(); setUser(null); }
  };

  function forgetUnavailableSession() {
    void unregisterPush(false).catch(() => undefined);
    clearAuthStorage(); disconnectSocket(); queryClient.clear(); setUser(null); setSessionUnavailable(false);
  }

  return <AuthContext.Provider value={{ user, login, logout, refreshUser, isAuthenticated: !!user, isLoading }}>{sessionUnavailable ? <PublicLayout><div className="space-y-5"><h1 className="text-2xl font-semibold">Não foi possível conectar</h1><p role="status" className="text-muted-foreground">Seu acesso foi mantido. Verifique a conexão e tente novamente para carregar seus dados com segurança.</p><Button disabled={isLoading} onClick={() => setAttempt((value) => value + 1)}>{isLoading ? "Reconectando…" : "Tentar novamente"}</Button><Button variant="outline" onClick={forgetUnavailableSession}>Sair deste dispositivo</Button></div></PublicLayout> : children}</AuthContext.Provider>;
}

export function useAuth() { const ctx = useContext(AuthContext); if (!ctx) throw new Error("useAuth must be used within AuthProvider"); return ctx; }
