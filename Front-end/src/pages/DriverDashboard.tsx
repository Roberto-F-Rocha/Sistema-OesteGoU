import { lazy, Suspense } from "react";
import PageLoading from "@/components/PageLoading";
import { Routes, Route, Navigate } from "react-router-dom";
import { Bus, Calendar, Users, FileText, Bell } from "lucide-react";
import DashboardLayout from "@/components/DashboardLayout";
import MyDocuments from "./documents/MyDocuments";

const navItems = [
  { label: "Minha Escala", path: "/motorista", icon: Calendar },
  { label: "Embarque e avisos", path: "/motorista/embarque", icon: Bus },
  { label: "Alunos", path: "/motorista/alunos", icon: Users },
  { label: "Frota", path: "/motorista/frota", icon: Bus },
  { label: "Notificações", path: "/motorista/notificacoes", icon: Bell },
  { label: "Documentos", path: "/motorista/documentos", icon: FileText },
];

const DriverSchedule = lazy(() => import("./driver/DriverSchedule"));
const DriverStudents = lazy(() => import("./driver/DriverStudents"));
const DriverFleet = lazy(() => import("./driver/DriverFleet"));
const DriverNotifications = lazy(() => import("./driver/DriverNotifications"));
const DriverBoarding = lazy(() => import("./driver/DriverBoarding"));

export default function DriverDashboard() {
  return (
    <DashboardLayout navItems={navItems} title="Painel do Motorista">
      <Suspense fallback={<PageLoading embedded />}><Routes>
        <Route index element={<DriverSchedule />} />
        <Route path="embarque" element={<DriverBoarding />} />
        <Route path="alunos" element={<DriverStudents />} />
        <Route path="frota" element={<DriverFleet />} />
        <Route path="notificacoes" element={<DriverNotifications />} />
        <Route path="documentos" element={<MyDocuments />} />
        <Route path="*" element={<Navigate to="/motorista" replace />} />
      </Routes></Suspense>
    </DashboardLayout>
  );
}
