import { lazy, Suspense } from "react";
import PageLoading from "@/components/PageLoading";
import { Routes, Route, Navigate } from "react-router-dom";
import {
  Activity,
  Bell,
  Bus,
  Calendar,
  FileText,
  GraduationCap,
  LayoutDashboard,
  MapPin,
  School,
  Truck,
  Link2,
  Wrench,
} from "lucide-react";
import DashboardLayout from "@/components/DashboardLayout";
import { useAuth } from "@/contexts/AuthContext";
import NotificationInbox from "@/components/notifications/NotificationInbox";

const AdminOverview = lazy(() => import("./admin/AdminOverview"));
const AdminStudents = lazy(() => import("./admin/AdminStudents"));
const AdminDrivers = lazy(() => import("./admin/AdminDrivers"));
const AdminSchedules = lazy(() => import("./admin/AdminSchedules"));
const AdminFleet = lazy(() => import("./admin/AdminFleet"));
const AdminUniversities = lazy(() => import("./admin/AdminUniversities"));
const AdminPickupPoints = lazy(() => import("./admin/AdminPickupPoints"));
const AdminDocuments = lazy(() => import("./admin/AdminDocuments"));
const AdminPush = lazy(() => import("./admin/AdminPush"));
const AdminPartnerships = lazy(() => import("./admin/AdminPartnerships"));
const AdminAnalytics = lazy(() => import("./admin/AdminAnalytics"));
const AdminMaintenance = lazy(() => import("./admin/AdminMaintenance"));
const AdminOccupancy = lazy(() => import("./admin/AdminOccupancy"));
const AdminResponsibles = lazy(() => import("./admin/AdminResponsibles"));
const AdminOperations = lazy(() => import("./admin/AdminOperations"));
const AdminEnrollments = lazy(() => import("./admin/AdminEnrollments"));
const AdminStudentRequests = lazy(() => import("./admin/AdminStudentRequests"));
const AdminReports = lazy(() => import("./admin/AdminReports"));
const AdminAudit = lazy(() => import("./admin/AdminAudit"));

export default function AdminDashboard() {
  const { user } = useAuth();
  const adminCity = user?.city?.name ?? "Riacho da Cruz";
  const adminState = user?.city?.state ?? "RN";

  const navItems = [
    { label: "Painel", path: "/admin", group: "Visão geral", icon: LayoutDashboard },
    { label: "Operação e calendário", path: "/admin/operacao", group: "Operação do transporte", icon: Calendar },
    { label: "Matrícula e renovação", path: "/admin/matriculas", group: "Pessoas e documentos", icon: GraduationCap },
    { label: "Solicitações", path: "/admin/solicitacoes", group: "Pessoas e documentos", icon: FileText },
    { label: "Relatórios", path: "/admin/relatorios", group: "Comunicação e gestão", icon: FileText },
    { label: "Auditoria", path: "/admin/auditoria", group: "Comunicação e gestão", icon: Activity },
    { label: "Analytics", path: "/admin/analytics", group: "Visão geral", icon: Activity },
    { label: "Parcerias", path: "/admin/parcerias", group: "Comunicação e gestão", icon: Link2 },
    { label: "Alunos", path: "/admin/alunos", group: "Pessoas e documentos", icon: GraduationCap },
    { label: "Lotação por turno", path: "/admin/lotacao", group: "Operação do transporte", icon: Bus },
    { label: "Motoristas", path: "/admin/motoristas", group: "Pessoas e documentos", icon: Truck },
    { label: "Responsáveis", path: "/admin/responsaveis", group: "Pessoas e documentos", icon: GraduationCap },
    { label: "Frota", path: "/admin/frota", group: "Operação do transporte", icon: Bus },
    { label: "Manutenção", path: "/admin/manutencao", group: "Operação do transporte", icon: Wrench },
    { label: "Horários", path: "/admin/horarios", group: "Operação do transporte", icon: Calendar },
    { label: "Universidades", path: "/admin/universidade", group: "Comunicação e gestão", icon: School },
    { label: "Pontos", path: "/admin/pontos", group: "Operação do transporte", icon: MapPin },
    { label: "Documentos", path: "/admin/documentos", group: "Pessoas e documentos", icon: FileText },
    { label: "Notificações recebidas", path: "/admin/notificacoes", group: "Comunicação e gestão", icon: Bell },
    { label: "Enviar avisos", path: "/admin/push", group: "Comunicação e gestão", icon: Bell },
  ];

  return (
    <DashboardLayout navItems={navItems} title={`Administração · ${adminCity}`}>
      <Suspense fallback={<PageLoading embedded />}><Routes>
        <Route index element={<AdminOverview adminCity={adminCity} adminState={adminState} />} />
        <Route path="operacao" element={<AdminOperations />} />
        <Route path="matriculas" element={<AdminEnrollments />} />
        <Route path="solicitacoes" element={<AdminStudentRequests />} />
        <Route path="relatorios" element={<AdminReports />} />
        <Route path="auditoria" element={<AdminAudit />} />
        <Route path="analytics" element={<AdminAnalytics />} />
        <Route path="parcerias" element={<AdminPartnerships />} />
        <Route path="alunos" element={<AdminStudents adminCity={adminCity} adminState={adminState} />} />
        <Route path="lotacao" element={<AdminOccupancy />} />
        <Route path="responsaveis" element={<AdminResponsibles />} />
        <Route path="motoristas" element={<AdminDrivers adminCity={adminCity} adminState={adminState} />} />
        <Route path="frota" element={<AdminFleet adminCity={adminCity} adminState={adminState} />} />
        <Route path="manutencao" element={<AdminMaintenance />} />
        <Route path="horarios" element={<AdminSchedules adminCity={adminCity} adminState={adminState} />} />
        <Route path="universidade" element={<AdminUniversities adminCity={adminCity} adminState={adminState} />} />
        <Route path="pontos" element={<AdminPickupPoints adminCity={adminCity} adminState={adminState} />} />
        <Route path="documentos" element={<AdminDocuments />} />
        <Route path="push" element={<AdminPush />} />
        <Route path="notificacoes" element={<NotificationInbox />} />
        <Route path="turnos" element={<Navigate to="/admin/horarios" replace />} />
        <Route path="bi" element={<Navigate to="/admin/analytics" replace />} />
        <Route path="universidades" element={<Navigate to="/admin/universidade" replace />} />
        <Route path="escalas" element={<Navigate to="/admin/horarios" replace />} />
        <Route path="pontos-embarque" element={<Navigate to="/admin/pontos" replace />} />
        <Route path="docs" element={<Navigate to="/admin/documentos" replace />} />
        <Route path="*" element={<Navigate to="/admin" replace />} />
      </Routes></Suspense>
    </DashboardLayout>
  );
}
