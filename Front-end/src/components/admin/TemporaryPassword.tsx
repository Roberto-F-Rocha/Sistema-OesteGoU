import { useState } from "react";
import { api } from "@/lib/api";
import { featureError } from "@/hooks/useFeatureData";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";

export default function TemporaryPassword({ userId }: { userId: number }) {
  const [open, setOpen] = useState(false); const [saving, setSaving] = useState(false); const [error, setError] = useState(""); const [password, setPassword] = useState(""); const [email, setEmail] = useState(""); const [reveal, setReveal] = useState(false);
  async function generate() { setSaving(true); setError(""); try { const { data } = await api.post(`/admin/users/${userId}/temporary-password`); setPassword(data.temporaryPassword); setEmail(data.email); } catch (cause) { setError(featureError(cause)); } finally { setSaving(false); } }
  function close(value: boolean) { if (!saving) { setOpen(value); setPassword(""); setEmail(""); setError(""); setReveal(false); } }
  return <><Button variant="outline" size="sm" onClick={() => setOpen(true)}>Recuperar acesso</Button><Dialog open={open} onOpenChange={close}><DialogContent><DialogHeader><DialogTitle>Senha temporária</DialogTitle><DialogDescription>As sessões atuais serão encerradas. O titular precisará trocar a senha no próximo acesso. A credencial será exibida somente aqui.</DialogDescription></DialogHeader>{error && <p role="alert" className="text-sm text-destructive">{error}</p>}{password ? <><p className="text-sm">{email}</p><Input aria-label="Senha temporária" type={reveal ? "text" : "password"} readOnly value={password} /><div className="flex gap-2"><Button variant="outline" onClick={() => setReveal(!reveal)}>{reveal ? "Ocultar" : "Mostrar"}</Button><Button variant="outline" onClick={async () => { try { await navigator.clipboard.writeText(password); } catch { setError("Não foi possível copiar. Use Mostrar."); } }}>Copiar</Button><Button onClick={() => close(false)}>Concluir</Button></div></> : <Button disabled={saving} onClick={() => void generate()}>{saving ? "Gerando..." : "Gerar senha e encerrar sessões"}</Button>}</DialogContent></Dialog></>;
}
