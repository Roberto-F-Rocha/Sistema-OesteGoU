import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { api } from "@/lib/api";

export default function StaffRegistration({ role, onCreated }: { role: "admin" | "driver"; onCreated: () => void | Promise<void> }) {
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [credential, setCredential] = useState<{ email: string; password: string } | null>(null);
  const [reveal, setReveal] = useState(false);
  const label = role === "admin" ? "responsável" : "motorista";
  function close() { if (!saving) { setOpen(false); setCredential(null); setReveal(false); setError(""); } }
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setSaving(true); setError("");
    const values = new FormData(event.currentTarget);
    try {
      const body = role === "driver" ? values : { nome: values.get("nome"), email: values.get("email"), phone: values.get("phone"), cpf: values.get("cpf") };
      const { data } = await api.post(role === "driver" ? "/admin/drivers" : "/admin/admins", body);
      setCredential({ email: data.user.email, password: data.temporaryPassword });
      await onCreated();
    } catch (cause) { setError((cause as { response?: { data?: { error?: string } } }).response?.data?.error ?? "Não foi possível cadastrar."); }
    finally { setSaving(false); }
  }
  return <><Button onClick={() => setOpen(true)}>Cadastrar {label}</Button><Dialog open={open} onOpenChange={(value) => value ? setOpen(true) : close()}><DialogContent className="max-h-[90vh] overflow-y-auto"><DialogHeader><DialogTitle>{credential ? "Cadastro concluído" : `Cadastrar ${label}`}</DialogTitle><DialogDescription>O acesso ficará vinculado ao seu município. A senha deverá ser alterada no primeiro acesso.</DialogDescription></DialogHeader>{error && <p role="alert" className="text-destructive text-sm">{error}</p>}{credential ? <div className="space-y-3"><p className="text-sm">Entregue estas credenciais ao responsável pela conta. A senha temporária será exibida somente aqui.</p><p className="font-medium break-all">{credential.email}</p><Label htmlFor="temporary-password">Senha temporária</Label><Input id="temporary-password" type={reveal ? "text" : "password"} value={credential.password} readOnly autoComplete="off" /><div className="flex flex-wrap gap-2"><Button variant="outline" onClick={() => setReveal(!reveal)}>{reveal ? "Ocultar" : "Mostrar senha"}</Button><Button variant="outline" onClick={async () => { try { await navigator.clipboard.writeText(credential.password); } catch { setError("Não foi possível copiar. Use Mostrar senha."); } }}>Copiar senha</Button><Button onClick={close}>Concluir</Button></div></div> : <form onSubmit={(event) => void submit(event)} className="space-y-3"><div><Label htmlFor="staff-name">Nome</Label><Input id="staff-name" name="nome" required minLength={3} maxLength={120} /></div><div><Label htmlFor="staff-email">E-mail</Label><Input id="staff-email" type="email" name="email" required /></div><div><Label htmlFor="staff-cpf">CPF (opcional)</Label><Input id="staff-cpf" name="cpf" /></div><div><Label htmlFor="staff-phone">Telefone (opcional)</Label><Input id="staff-phone" name="phone" /></div>{role === "driver" && <><div><Label htmlFor="staff-photo">Foto obrigatória (até 8 MB)</Label><Input id="staff-photo" name="photo" type="file" accept="image/png,image/jpeg,image/webp" required /></div><div><Label htmlFor="staff-license">CNH obrigatória (até 8 MB)</Label><Input id="staff-license" name="driverLicense" type="file" accept="image/png,image/jpeg,image/webp,application/pdf" required /></div></>}<Button disabled={saving}>{saving ? "Cadastrando..." : `Cadastrar ${label}`}</Button></form>}</DialogContent></Dialog></>;
}
