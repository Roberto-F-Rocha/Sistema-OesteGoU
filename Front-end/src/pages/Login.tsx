import PublicLayout from "@/components/PublicLayout";
import { useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { GraduationCap, Shield, Truck, Eye, EyeOff } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { useAuth, UserRole } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";

const roles: { value: UserRole; label: string; icon: LucideIcon; desc: string }[] = [
  { value: "student", label: "Aluno", icon: GraduationCap, desc: "Veja viagens, informe ausências e consulte horários" },
  { value: "driver", label: "Motorista", icon: Truck, desc: "Acesse escalas e rotas" },
  { value: "admin", label: "Administrador", icon: Shield, desc: "Gerencie todo o sistema" },
];

export default function Login() {
  const [selectedRole, setSelectedRole] = useState<UserRole | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const loginMessage = (location.state as { message?: string } | null)?.message;
  const { toast } = useToast();

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRole || isSubmitting) return;

    setIsSubmitting(true);

    try {
      const result = await login(email, password, selectedRole);

      if (result.success) {
        navigate(selectedRole === "admin" ? "/admin" : selectedRole === "driver" ? "/motorista" : "/aluno");
        return;
      }

      toast({ title: "Erro ao entrar", description: result.error ?? "Não foi possível entrar.", variant: "destructive" });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <PublicLayout>
      <motion.div
        initial={{ opacity: 0, y: -20 }}
        animate={{ opacity: 1, y: 0 }}
        className="w-full max-w-md"
      >
        <div className="mb-7 space-y-3">
          {loginMessage && <p role="status" className="rounded-xl border border-primary/30 bg-primary/5 p-4 text-sm">{loginMessage}</p>}
          <p className="text-xs font-semibold uppercase tracking-widest text-primary">Bem-vindo ao OesteGoU</p>
          <h1 className="text-3xl font-semibold tracking-tight">Acesse sua conta</h1>
          <p className="text-sm leading-relaxed text-muted-foreground">Escolha seu perfil e entre para acompanhar o transporte.</p>
        </div>
        {!selectedRole ? (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-3">
            <p className="text-center text-sm text-muted-foreground mb-4">Selecione seu tipo de acesso</p>
            {roles.map((role, i) => (
              <motion.button
                key={role.value}
                initial={{ opacity: 0, x: -20 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: i * 0.1 }}
                onClick={() => setSelectedRole(role.value)}
                className="w-full flex items-center gap-4 p-5 rounded-2xl border border-border bg-card hover:border-primary hover:bg-primary/5 transition-all group"
              >
                <div className="w-12 h-12 rounded-xl bg-primary/10 flex items-center justify-center group-hover:bg-primary/20 transition-colors">
                  <role.icon className="w-6 h-6 text-primary" />
                </div>
                <div className="text-left">
                  <p className="font-heading font-semibold text-foreground">{role.label}</p>
                  <p className="text-sm text-muted-foreground">{role.desc}</p>
                </div>
              </motion.button>
            ))}
          </motion.div>
        ) : (
          <motion.form
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            onSubmit={handleLogin}
            className="space-y-5 rounded-2xl border bg-card p-5 shadow-sm sm:p-7"
          >
            <button
              type="button"
              onClick={() => setSelectedRole(null)}
              className="text-sm text-muted-foreground hover:text-foreground transition-colors"
            >
              ← Voltar
            </button>
            <div className="flex items-center gap-3 pb-4 border-b border-border">
              {(() => {
                const role = roles.find(r => r.value === selectedRole)!;
                return (
                  <>
                    <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center">
                      <role.icon className="w-5 h-5 text-primary" />
                    </div>
                    <div>
                      <p className="font-heading font-semibold text-foreground">{role.label}</p>
                      <p className="text-xs text-muted-foreground">{role.desc}</p>
                    </div>
                  </>
                );
              })()}
            </div>
            <div className="space-y-2">
              <Label htmlFor="email">Email</Label>
              <Input id="email" type="email" placeholder="seu@email.com" value={email} onChange={e => setEmail(e.target.value)} required />
            </div>
            <div className="space-y-2">
              <Label htmlFor="password">Senha</Label>
              <div className="relative">
                <Input id="password" type={showPassword ? "text" : "password"} placeholder="••••••••" value={password} onChange={e => setPassword(e.target.value)} required />
                <button type="button" onClick={() => setShowPassword(!showPassword)} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground">
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>
            <Button type="submit" className="w-full" disabled={isSubmitting}>
              {isSubmitting ? "Entrando..." : "Entrar"}
            </Button>
            <Button type="button" variant="link" className="w-full" onClick={() => navigate("/recuperar-acesso")}>Esqueci minha senha</Button>
            {selectedRole === "student" ? (
              <p className="text-xs text-center text-muted-foreground">
                Não tem conta?{" "}
                <button
                  type="button"
                  onClick={() => navigate("/cadastro/aluno")}
                  className="text-primary hover:underline font-medium"
                >
                  Cadastre-se
                </button>
              </p>
            ) : (
              <p className="text-xs text-center text-muted-foreground">
                {selectedRole === "driver"
                  ? "Motoristas recebem acesso da secretaria. Procure o administrador da sua cidade."
                  : "Para obter acesso administrativo, procure a gestão responsável pelo transporte."}
              </p>
            )}
          </motion.form>
        )}
      </motion.div>
    </PublicLayout>
  );
}
