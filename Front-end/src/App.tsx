import { lazy, Suspense } from "react";
import PageLoading from "@/components/PageLoading";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Route, Routes, Navigate } from "react-router-dom";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AuthProvider, useAuth } from "@/contexts/AuthContext";
import { NotificationProvider } from "@/contexts/NotificationContext";
import { AppearanceProvider } from "@/contexts/AppearanceContext";
import { AppInstallProvider } from "@/contexts/AppInstallContext";
import AppStatus from "@/components/AppStatus";
import AppErrorBoundary from "@/components/AppErrorBoundary";

const Index = lazy(() => import("./pages/Index"));
const Login = lazy(() => import("./pages/Login"));
const Register = lazy(() => import("./pages/Register"));
const AdminDashboard = lazy(() => import("./pages/AdminDashboard"));
const StudentDashboard = lazy(() => import("./pages/StudentDashboard"));
const DriverDashboard = lazy(() => import("./pages/DriverDashboard"));
const NotFound = lazy(() => import("./pages/NotFound"));
const ChangePassword = lazy(() => import("./pages/ChangePassword"));
const RecoverPassword = lazy(() => import("./pages/RecoverPassword"));
const AppEntry = lazy(() => import("./pages/AppEntry"));

const queryClient = new QueryClient();

function ProtectedRoute({ children, role }: { children: React.ReactNode; role: string }) {
  const { user, isAuthenticated, isLoading } = useAuth();
  if (isLoading) return <p className="p-6">Carregando...</p>;
  if (!isAuthenticated) return <Navigate to="/login" />;
  if (user?.role !== role) return <Navigate to="/login" />;
  if (user.mustChangePassword) return <Navigate to="/alterar-senha" replace />;
  return <>{children}</>;
}

function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<Index />} />
      <Route path="/app/*" element={<AppEntry />} />
      <Route path="/login" element={<Login />} />
      <Route path="/alterar-senha" element={<ChangePassword />} />
      <Route path="/recuperar-acesso" element={<RecoverPassword />} />
      <Route path="/redefinir-senha" element={<RecoverPassword />} />
      <Route path="/cadastro/aluno" element={<Register role="student" />} />
      <Route path="/cadastro/motorista" element={<Navigate to="/login" replace />} />
      <Route path="/cadastro/admin" element={<Navigate to="/login" replace />} />
      <Route path="/admin/*" element={<ProtectedRoute role="admin"><AdminDashboard /></ProtectedRoute>} />
      <Route path="/aluno/*" element={<ProtectedRoute role="student"><StudentDashboard /></ProtectedRoute>} />
      <Route path="/motorista/*" element={<ProtectedRoute role="driver"><DriverDashboard /></ProtectedRoute>} />
      <Route path="*" element={<NotFound />} />
    </Routes>
  );
}

const App = () => (
  <QueryClientProvider client={queryClient}>
    <AppearanceProvider><AppErrorBoundary><AppInstallProvider><BrowserRouter>
      <AuthProvider>
        <NotificationProvider>
          <TooltipProvider>
            <Toaster />
            <Sonner position="bottom-right" richColors expand={false} closeButton offset={20} />
            <AppStatus />
            <Suspense fallback={<PageLoading />}><AppRoutes /></Suspense>
          </TooltipProvider>
        </NotificationProvider>
      </AuthProvider>
    </BrowserRouter></AppInstallProvider></AppErrorBoundary></AppearanceProvider>
  </QueryClientProvider>
);

export default App;
