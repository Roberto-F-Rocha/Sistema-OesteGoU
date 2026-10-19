import { useState } from "react";
import { api } from "@/lib/api";
import { useFeatureData, featureError } from "@/hooks/useFeatureData";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";

export default function AgreementRoutes({ agreementId, selected, onSaved }: { agreementId: number; selected: number[]; onSaved: () => Promise<void> }) {
  const [open, setOpen] = useState(false); const [ids, setIds] = useState<number[]>([]); const [saving, setSaving] = useState(false); const [error, setError] = useState("");
  const routes = useFeatureData<{ id: number; name: string; active: boolean; schedule: { time: string } }[]>("/admin/routes", []);
  async function save() { setSaving(true); setError(""); try { await api.patch(`/cities/agreements/${agreementId}/routes`, { routeIds: ids }); await onSaved(); setOpen(false); } catch (cause) { setError(featureError(cause)); } finally { setSaving(false); } }
  return <><Button variant="outline" size="sm" onClick={() => { setIds(selected); setError(""); setOpen(true); }}>Rotas compartilhadas</Button><Dialog open={open} onOpenChange={(value) => { if (!saving) setOpen(value); }}><DialogContent className="max-h-[90vh] overflow-y-auto"><DialogHeader><DialogTitle>Disponibilizar minhas rotas</DialogTitle><DialogDescription>Escolha as rotas que os alunos do município parceiro poderão usar. Nenhum cadastro administrativo será compartilhado. A renovação da parceria é automática até o encerramento.</DialogDescription></DialogHeader>{(error || routes.error) && <p role="alert" className="text-sm text-destructive">{error || routes.error}</p>}{routes.data.filter((route) => route.active).map((route) => <label key={route.id} className="flex gap-2 text-sm"><input type="checkbox" checked={ids.includes(route.id)} onChange={(event) => setIds((current) => event.target.checked ? [...current, route.id] : current.filter((id) => id !== route.id))} />{route.name} · {route.schedule.time}</label>)}<p className="text-xs text-muted-foreground">Rotas já agendadas por data são mantidas caso a parceria seja encerrada.</p><Button disabled={saving || routes.loading} onClick={() => void save()}>Salvar rotas</Button></DialogContent></Dialog></>;
}
