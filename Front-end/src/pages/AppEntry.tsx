import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import PageLoading from "@/components/PageLoading";

// Manifest shortcuts contain no personal information and respect the active role.
export default function AppEntry() {
  const { user, isLoading } = useAuth();
  const { pathname } = useLocation();
  if (isLoading) return <PageLoading />;
  if (!user) return <Navigate to="/login" replace />;
  if (user.mustChangePassword) return <Navigate to="/alterar-senha" replace />;
  const base = { student: "/aluno", driver: "/motorista", admin: "/admin" }[user.role];
  const suffix = pathname.endsWith("/notificacoes") ? "/notificacoes" : pathname.endsWith("/cadastro") ? user.role === "student" ? "/perfil" : "/alterar-senha" : "";
  return <Navigate to={suffix === "/alterar-senha" ? suffix : base + suffix} replace />;
}
