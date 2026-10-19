import { lazy, Suspense } from "react";
import PageLoading from "@/components/PageLoading";
import { Routes, Route, Navigate } from "react-router-dom";
import { Bus, Clock, Bell, UserRound } from "lucide-react";
import DashboardLayout from "@/components/DashboardLayout";

const StudentTrip = lazy(() => import("./student/StudentDatedTrips"));
const StudentSchedules = lazy(() => import("./student/StudentSchedules"));
const StudentNotifications = lazy(() => import("./student/StudentNotifications"));
const StudentAccount = lazy(() => import("./student/StudentAccount"));

const navItems = [
  { label: "Minha Viagem", path: "/aluno", icon: Bus },
  { label: "Horários", path: "/aluno/horarios", icon: Clock },
  { label: "Notificações", path: "/aluno/notificacoes", icon: Bell },
  { label: "Meu cadastro", path: "/aluno/perfil", icon: UserRound },
];

export default function StudentDashboard() {
  return (
    <DashboardLayout navItems={navItems} title="Painel do Aluno">
      <Suspense fallback={<PageLoading embedded />}><Routes>
        <Route index element={<StudentTrip />} />
        <Route path="horarios" element={<StudentSchedules />} />
        <Route path="notificacoes" element={<StudentNotifications />} />
        <Route path="documentos" element={<Navigate to="/aluno/perfil?aba=documentos" replace />} />
        <Route path="acessibilidade" element={<Navigate to="/aluno/perfil?aba=acessibilidade" replace />} />
        <Route path="matricula" element={<Navigate to="/aluno/perfil?aba=matricula" replace />} />
        <Route path="perfil" element={<StudentAccount />} />
        <Route path="*" element={<Navigate to="/aluno" replace />} />
      </Routes></Suspense>
    </DashboardLayout>
  );
}
