import PaginatedContent from "@/components/PaginatedContent";
import { useState } from "react";
import { api } from "@/lib/api";
import { useFeatureData, featureError } from "@/hooks/useFeatureData";
import { useToast } from "@/hooks/use-toast";
import { transportDate } from "@/lib/tripDate";
import FeaturePanel from "@/components/FeaturePanel";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

interface Requirement { id: number; status: string; period: { name: string; startsOn: string; dueOn: string }; documents: { id: number; fileName: string; status: string; moderationReason?: string }[]; }
export default function StudentEnrollment() {
  const list = useFeatureData<Requirement[]>("/students/enrollments", []); const [saving, setSaving] = useState(false); const { toast } = useToast();
  async function submit(event: React.FormEvent<HTMLFormElement>, id: number) {
    event.preventDefault(); const form = new FormData(event.currentTarget); const file = form.get("file") as File;
    if (!file || file.size > 8 * 1024 * 1024) { toast({ title: "Envie PDF ou imagem de até 8 MB", variant: "destructive" }); return; }
    form.append("type", "enrollment_proof"); form.append("enrollmentRequirementId", String(id)); setSaving(true);
    try { await api.post("/upload", form); await list.reload(); toast({ title: "Comprovante enviado para análise" }); }
    catch (cause) { toast({ title: "Erro ao enviar", description: featureError(cause), variant: "destructive" }); }
    finally { setSaving(false); }
  }
  return <FeaturePanel headingLevel={2} title="Renovação de matrícula" description="Envie o comprovante no período definido pelo município. Pendências geram avisos; as viagens continuam até decisão administrativa." {...list} reload={() => void list.reload()}>{!list.loading && !list.data.length && <p>Nenhum período de renovação disponível.</p>}{<PaginatedContent preserve label="Renovações" pageSize={4}>{list.data.map((item) => <section key={item.id} className="rounded-xl border bg-card p-4 space-y-3"><h2 className="font-semibold">{item.period.name}</h2><p className="text-sm">{item.period.startsOn} a {item.period.dueOn}</p><p className="text-sm">{item.status === "approved" ? "Comprovante aprovado" : item.status === "rejected" ? "Comprovante rejeitado: envie novamente" : item.documents.length ? "Em análise" : "Envio pendente"}{item.status !== "approved" && item.period.dueOn < transportDate() ? " · Prazo vencido" : ""}</p>{item.documents.map((document) => <p key={document.id} className="text-sm text-muted-foreground">{document.fileName} · {document.status === "approved" ? "Aprovado" : document.status === "rejected" ? "Rejeitado" : "Em análise"}{document.moderationReason ? ` · ${document.moderationReason}` : ""}</p>)}{item.status !== "approved" && <form className="space-y-2" onSubmit={(event) => void submit(event, item.id)}><Label htmlFor={`enrollment-${item.id}`}>Comprovante (PDF ou imagem, até 8 MB)</Label><Input id={`enrollment-${item.id}`} name="file" type="file" required accept="application/pdf,image/jpeg,image/png,image/webp" /><Button disabled={saving || item.period.startsOn > transportDate()}>Enviar comprovante</Button></form>}</section>)}</PaginatedContent>}</FeaturePanel>;
}
