import { useState } from "react";
import { api } from "@/lib/api";
import { transportDate } from "@/lib/tripDate";
import { featureError } from "@/hooks/useFeatureData";
import FeaturePanel from "@/components/FeaturePanel";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export default function AdminReports() {
  const [from, setFrom] = useState(transportDate()); const [to, setTo] = useState(transportDate()); const [saving, setSaving] = useState(false); const [error, setError] = useState("");
  async function download(format: "pdf" | "xlsx") {
    setSaving(true); setError("");
    try { const response = await api.get("/admin/reports", { params: { from, to, format }, responseType: "blob" }); const url = URL.createObjectURL(response.data); const anchor = document.createElement("a"); anchor.href = url; anchor.download = `OesteGoU-${from}-${to}.${format}`; anchor.click(); window.setTimeout(() => URL.revokeObjectURL(url), 1000); }
    catch (cause) { const blob = (cause as { response?: { data?: Blob } }).response?.data; if (blob instanceof Blob) { try { setError(JSON.parse(await blob.text()).error); } catch { setError("Não foi possível exportar."); } } else setError(featureError(cause)); }
    finally { setSaving(false); }
  }
  return <FeaturePanel title="Relatórios" description="Dados do seu município. PDF e Excel incluem viagens, previstos, embarques, ausências, lotação, matrícula, transferências, parcerias e manutenção." error={error}><section className="rounded-xl border bg-card p-4 space-y-4"><div className="flex flex-wrap gap-3"><div><Label htmlFor="report-from">Início</Label><Input id="report-from" type="date" value={from} onChange={(event) => setFrom(event.target.value)} /></div><div><Label htmlFor="report-to">Fim</Label><Input id="report-to" type="date" value={to} onChange={(event) => setTo(event.target.value)} /></div></div><p className="text-sm text-muted-foreground">Selecione até um ano por exportação. Ausência informada e não embarque são apresentados separadamente. Excel contém uma aba para cada assunto.</p><div className="flex gap-2"><Button disabled={saving || !from || !to || to < from} onClick={() => void download("pdf")}>{saving ? "Gerando..." : "Exportar PDF"}</Button><Button variant="outline" disabled={saving || !from || !to || to < from} onClick={() => void download("xlsx")}>Exportar Excel</Button></div></section></FeaturePanel>;
}
