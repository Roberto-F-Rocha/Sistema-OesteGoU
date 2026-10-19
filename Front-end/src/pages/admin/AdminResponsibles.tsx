import PaginatedContent from "@/components/PaginatedContent";
import { useEffect, useState } from "react";
import { Users } from "lucide-react";
import PageHeader from "@/components/admin/PageHeader";
import StaffRegistration from "@/components/admin/StaffRegistration";
import TemporaryPassword from "@/components/admin/TemporaryPassword";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { useAuth } from "@/contexts/AuthContext";

interface Responsible { id: number; nome: string; email: string; status: string; mustChangePassword: boolean; }
export default function AdminResponsibles() {
  const { user } = useAuth();
  const [users, setUsers] = useState<Responsible[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState<number | null>(null);
  async function load() {
    try { const { data } = await api.get("/admin/admins"); setUsers(data); setError(""); }
    catch { setError("Não foi possível carregar os responsáveis."); }
    finally { setLoading(false); }
  }
  useEffect(() => { void load(); }, []);
  async function toggle(account: Responsible) {
    setSaving(account.id);
    try { await api.patch(`/admin/users/${account.id}/status`, { status: account.status === "active" ? "inactive" : "active" }); await load(); }
    catch { setError("Não foi possível atualizar o responsável."); }
    finally { setSaving(null); }
  }
  return <div className="max-w-5xl mx-auto space-y-5"><PageHeader title="Responsáveis" icon={Users} description="Administradores com acesso ao seu município." actions={<StaffRegistration role="admin" onCreated={load} />} />{error && <p role="alert" className="text-destructive">{error}<Button variant="ghost" onClick={() => void load()}>Tentar novamente</Button></p>}{loading ? <p>Carregando...</p> : <div className="space-y-3">{<PaginatedContent label="Responsáveis" pageSize={4}>{users.map((account) => <div key={account.id} className="rounded-xl border bg-card p-4 flex flex-wrap items-center justify-between gap-3"><div><p className="font-medium">{account.nome}</p><p className="text-sm text-muted-foreground">{account.email} · {account.status === "active" ? "Ativo" : "Inativo"}{account.mustChangePassword ? " · Aguardando troca de senha" : ""}</p></div>{account.id !== user?.id && account.status === "active" && <TemporaryPassword userId={account.id} />}{account.id !== user?.id && <Button variant="outline" disabled={saving === account.id} onClick={() => void toggle(account)}>{account.status === "active" ? "Desativar" : "Ativar"}</Button>}</div>)}</PaginatedContent>}</div>}</div>;
}
