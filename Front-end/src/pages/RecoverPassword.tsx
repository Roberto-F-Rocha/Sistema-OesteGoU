import PublicLayout from "@/components/PublicLayout";
import { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { api } from "@/lib/api";
import { featureError } from "@/hooks/useFeatureData";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export default function RecoverPassword() {
  const location = useLocation(); const reset = location.pathname === "/redefinir-senha";
  const [token] = useState(() => new URLSearchParams(location.hash.slice(1)).get("token") ?? "");
  const [saving, setSaving] = useState(false); const [message, setMessage] = useState(""); const [error, setError] = useState(""); const [done, setDone] = useState(false);
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); const form = new FormData(event.currentTarget); setError(""); setSaving(true);
    if (reset && form.get("newPassword") !== form.get("confirm")) { setError("A confirmação não corresponde à senha."); setSaving(false); return; }
    try { const { data } = await api.post(reset ? "/auth/reset-password" : "/auth/forgot-password", reset ? { token, newPassword: form.get("newPassword") } : { email: form.get("email") }); setMessage(reset ? "Senha alterada. Entre novamente com a nova senha." : data.message); setDone(true); if (reset) window.history.replaceState(null, "", location.pathname); }
    catch (cause) { setError(featureError(cause)); }
    finally { setSaving(false); }
  }
  return <PublicLayout><div className="w-full max-w-md rounded-xl border bg-card p-6 space-y-4"><h1 className="text-2xl font-heading font-bold">{reset ? "Definir nova senha" : "Recuperar acesso"}</h1><p className="text-sm text-muted-foreground">{reset ? "O link é válido por 30 minutos e só pode ser utilizado uma vez." : "Informe seu e-mail cadastrado. Se precisar, a administração também pode gerar uma senha temporária."}</p>{message && <p role="status" className="text-sm text-primary">{message}</p>}{error && <p role="alert" className="text-sm text-destructive">{error}</p>}{!done && <form onSubmit={(event) => void submit(event)} className="space-y-3">{reset ? <><Label htmlFor="recover-password">Nova senha</Label><Input id="recover-password" name="newPassword" type="password" autoComplete="new-password" required minLength={8} /><Label htmlFor="recover-confirm">Confirme a nova senha</Label><Input id="recover-confirm" name="confirm" type="password" autoComplete="new-password" required />{!token && <p className="text-sm text-destructive">Link incompleto. Solicite uma nova recuperação.</p>}</> : <><Label htmlFor="recover-email">E-mail cadastrado</Label><Input id="recover-email" name="email" type="email" autoComplete="email" required /></>}<Button className="w-full" disabled={saving || reset && !token}>{saving ? "Enviando..." : reset ? "Salvar nova senha" : "Enviar instruções"}</Button></form>}<Link to="/login" className="text-sm text-primary underline inline-block">Voltar para login</Link></div></PublicLayout>;
}
