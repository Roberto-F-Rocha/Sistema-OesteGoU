import DisclosureSection from "@/components/DisclosureSection";
import PaginatedContent from "@/components/PaginatedContent";
import { useState } from "react";
import { Link } from "react-router-dom";
import { api } from "@/lib/api";
import { useFeatureData, featureError } from "@/hooks/useFeatureData";
import { useToast } from "@/hooks/use-toast";
import FeaturePanel from "@/components/FeaturePanel";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { transportDate } from "@/lib/tripDate";

interface Period { id: number; name: string; startsOn: string; dueOn: string; requirements: { id: number; status: string; user: { nome: string; institution?: string } }[]; }
export default function AdminEnrollments() {
  const list = useFeatureData<Period[]>("/admin/enrollment-periods", []); const [saving, setSaving] = useState(false); const { toast } = useToast();
  async function create(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); const form = new FormData(event.currentTarget); setSaving(true);
    try { await api.post("/admin/enrollment-periods", Object.fromEntries(form)); await list.reload(); toast({ title: "Período aberto e alunos avisados" }); }
    catch (cause) { toast({ title: "Não foi possível abrir o período", description: featureError(cause), variant: "destructive" }); }
    finally { setSaving(false); }
  }
  return <FeaturePanel title="Matrícula e renovação" description="Aprovar um comprovante libera automaticamente o aluno pendente. Contas bloqueadas ou desativadas continuam sob decisão administrativa." {...list} reload={() => void list.reload()}><DisclosureSection title="Abrir período de renovação"><form onSubmit={(event) => void create(event)} className=" grid sm:grid-cols-3 gap-3"><div><Label htmlFor="period-name">Semestre / período</Label><Input id="period-name" name="name" placeholder="Ex.: 2026.2" minLength={3} maxLength={80} required /></div><div><Label htmlFor="period-start">Início</Label><Input id="period-start" name="startsOn" type="date" defaultValue={transportDate()} required /></div><div><Label htmlFor="period-due">Prazo de envio</Label><Input id="period-due" name="dueOn" type="date" required /></div><Button disabled={saving}>Abrir período e avisar</Button></form></DisclosureSection><Link to="/admin/documentos" className="inline-block text-primary underline">Analisar comprovantes enviados</Link>{<PaginatedContent label="Renovações de matrícula" pageSize={4}>{list.data.map((period) => <section key={period.id} className="rounded-xl border bg-card p-4 space-y-3"><h2 className="font-semibold">{period.name} · {period.startsOn} a {period.dueOn}</h2>{!period.requirements.length && <p className="text-sm text-muted-foreground">Sem alunos vinculados ao período.</p>}{<PaginatedContent label={`Alunos do período ${period.name}`} pageSize={4}>{period.requirements.map((item) => <div key={item.id} className="border-t py-2 text-sm flex flex-wrap justify-between gap-2"><span>{item.user.nome} · {item.user.institution}</span><span>{item.status === "approved" ? "Aprovado" : item.status === "rejected" ? "Rejeitado" : "Pendente / em análise"}{item.status !== "approved" && period.dueOn < transportDate() ? " · Prazo vencido" : ""}</span></div>)}</PaginatedContent>}</section>)}</PaginatedContent>}</FeaturePanel>;
}
