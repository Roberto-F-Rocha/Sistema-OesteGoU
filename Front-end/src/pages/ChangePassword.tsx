import PublicLayout from "@/components/PublicLayout";
import { useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { api } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export default function ChangePassword({ embedded = false }: { embedded?: boolean }) {
  const { user, isLoading, logout } = useAuth();
  const navigate = useNavigate();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  if (isLoading) return <p className="p-6">Carregando...</p>;
  if (!user) return <Navigate to="/login" replace />;
  if (!embedded && user.role === "student" && !user.mustChangePassword) return <Navigate to="/aluno/perfil?aba=senha" replace />;
  async function submit(event: React.FormEvent) {
    event.preventDefault(); setError("");
    if (newPassword !== confirm) { setError("A confirmação não corresponde à nova senha."); return; }
    setSaving(true);
    try { await api.post("/auth/change-password", { currentPassword, newPassword }); await logout(false); navigate("/login", { replace: true, state: { message: "Senha alterada. Entre com sua nova senha." } }); }
    catch (cause) { setError((cause as { response?: { data?: { error?: string } } }).response?.data?.error ?? "Não foi possível alterar a senha."); }
    finally { setSaving(false); }
  }
  const Wrapper = embedded ? "div" : PublicLayout;
  const Heading = embedded ? "h2" : "h1";
  return (
    <Wrapper>
      <form onSubmit={(event) => void submit(event)} className="mx-auto w-full max-w-md rounded-2xl border bg-card p-5 sm:p-7 space-y-5 shadow-sm">
        <Heading className="text-2xl font-bold">{embedded ? "Alterar senha" : "Defina sua senha"}</Heading>
        <p className="text-sm text-muted-foreground">{user.mustChangePassword ? "Troque a senha temporária para acessar o sistema." : "Altere sua senha de acesso."} Após salvar, entre novamente.</p>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <div>
          <Label htmlFor="current-password">Senha atual ou temporária</Label>
          <Input id="current-password" type="password" autoComplete="current-password" required value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} />
        </div>
        <div>
          <Label htmlFor="new-password">Nova senha (mínimo 8 caracteres)</Label>
          <Input id="new-password" type="password" autoComplete="new-password" minLength={8} required value={newPassword} onChange={(event) => setNewPassword(event.target.value)} />
        </div>
        <div>
          <Label htmlFor="confirm-password">Confirme a nova senha</Label>
          <Input id="confirm-password" type="password" autoComplete="new-password" required value={confirm} onChange={(event) => setConfirm(event.target.value)} />
        </div>
        <Button className="w-full" disabled={saving}>{saving ? "Salvando..." : "Salvar senha"}</Button>
        {!embedded && <Button type="button" variant="ghost" className="w-full" disabled={saving} onClick={() => void logout()}>Sair</Button>}
      </form>
    </Wrapper>
  );
}
