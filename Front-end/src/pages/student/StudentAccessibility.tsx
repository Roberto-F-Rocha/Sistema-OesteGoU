import { useEffect, useRef, useState } from "react";
import { HandHeart, Pencil, ShieldCheck } from "lucide-react";
import AccessibilityFields, { type AccessibilityData } from "@/components/AccessibilityFields";
import { Button } from "@/components/ui/button";
import DisclosureSection from "@/components/DisclosureSection";
import { api } from "@/lib/api";
import { useToast } from "@/hooks/use-toast";

const labels: Record<string, string> = { pcd: "Pessoa com deficiência (PCD)", reduced_mobility: "Mobilidade reduzida", pregnant: "Gestante", elderly: "Pessoa idosa", other_accessibility: "Outra necessidade de apoio" };
const empty: AccessibilityData = { accessibilityCategories: [], accessibilityNeeds: "" };
export default function StudentAccessibility() {
  const [value, setValue] = useState<AccessibilityData>(empty); const [saved, setSaved] = useState<AccessibilityData>(empty);
  const [loading, setLoading] = useState(true); const [saving, setSaving] = useState(false); const [editing, setEditing] = useState(false); const [error, setError] = useState("");
  const heading = useRef<HTMLHeadingElement>(null); const { toast } = useToast();
  async function load() {
    setLoading(true); setError("");
    try { const { data } = await api.get("/students/me/accessibility"); const next = { accessibilityCategories: data.accessibilityCategories ?? [], accessibilityNeeds: data.accessibilityNeeds ?? "" }; setValue(next); setSaved(next); }
    catch { setError("Não foi possível carregar suas informações de apoio no transporte."); }
    finally { setLoading(false); }
  }
  useEffect(() => { void load(); }, []);
  function edit(next: boolean) { setEditing(next); requestAnimationFrame(() => heading.current?.focus({ preventScroll: true })); }
  async function save() {
    setSaving(true);
    try { const { data } = await api.patch("/students/me/accessibility", value); const next = { accessibilityCategories: data.accessibilityCategories, accessibilityNeeds: data.accessibilityNeeds ?? "" }; setValue(next); setSaved(next); edit(false); toast({ title: "Apoio no transporte atualizado", description: "A prioridade também foi atualizada nas viagens agendadas." }); }
    catch { toast({ title: "Não foi possível salvar", description: "Suas alterações permanecem aqui para tentar novamente.", variant: "destructive" }); }
    finally { setSaving(false); }
  }
  return <section className="mx-auto max-w-2xl space-y-5"><div className="flex items-start justify-between gap-3"><div><h2 ref={heading} tabIndex={-1} className="text-xl font-semibold">Apoio no transporte</h2><p className="mt-1 text-sm text-muted-foreground">Preferências de embarque, comunicação e prioridade nas suas viagens.</p></div><HandHeart aria-hidden="true" className="h-7 w-7 shrink-0 text-primary" /></div>
    {loading ? <p role="status">Carregando…</p> : error ? <div role="alert" className="space-y-3"><p>{error}</p><Button onClick={() => void load()}>Tentar novamente</Button></div> : editing ? <form onSubmit={(event) => { event.preventDefault(); void save(); }} className="space-y-5 rounded-2xl border bg-card p-4 sm:p-6"><AccessibilityFields value={value} onChange={setValue} disabled={saving} /><div className="flex flex-wrap gap-2 border-t pt-4"><Button disabled={saving}>{saving ? "Salvando…" : "Salvar apoio no transporte"}</Button><Button type="button" variant="outline" disabled={saving} onClick={() => { setValue(saved); edit(false); }}>Cancelar</Button></div></form> : <div className="space-y-4 rounded-2xl border bg-card p-5">
      {saved.accessibilityCategories.length ? <><p className="flex items-center gap-2 font-semibold text-primary"><ShieldCheck aria-hidden="true" className="h-5 w-5" />Prioridade no transporte ativa</p><ul className="flex flex-wrap gap-2">{saved.accessibilityCategories.map((category) => <li key={category} className="rounded-lg bg-muted px-3 py-1.5 text-sm">{labels[category] ?? "Outra necessidade de apoio"}</li>)}</ul><div className="rounded-xl bg-muted/50 p-4"><h3 className="text-sm font-semibold">Orientações para a equipe</h3><p className="mt-1 whitespace-pre-wrap break-words text-sm text-muted-foreground">{saved.accessibilityNeeds || "Nenhuma orientação adicional informada."}</p></div><p className="text-sm text-muted-foreground">Sua prioridade permanece ao escolher outro turno ou alterar a volta.</p></> : <><h3 className="font-semibold">Nenhuma necessidade informada</h3><p className="text-sm text-muted-foreground">Se precisar de apoio ou tiver uma condição de prioridade, você pode informar quando quiser.</p></>}
      <Button type="button" variant="outline" onClick={() => edit(true)}><Pencil aria-hidden="true" />{saved.accessibilityCategories.length ? "Editar apoio no transporte" : "Configurar apoio no transporte"}</Button>
    </div>}
    <DisclosureSection title="Privacidade e ajustes do aplicativo"><div className="space-y-3 text-sm text-muted-foreground"><p>A administração do seu município consulta as informações do cadastro. O motorista recebe apenas a indicação de prioridade e as orientações de apoio das viagens que conduz. Não é necessário enviar laudos ou diagnósticos.</p><p>Para mudar as cores, o tamanho do texto e as animações, use o botão “Acessibilidade do aplicativo” no cabeçalho. Esses ajustes são independentes do seu cadastro de transporte.</p></div></DisclosureSection>
  </section>;
}
