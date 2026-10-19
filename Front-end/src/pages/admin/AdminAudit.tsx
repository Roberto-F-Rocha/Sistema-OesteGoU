import { useState } from "react";
import { useFeatureData } from "@/hooks/useFeatureData";
import FeaturePanel from "@/components/FeaturePanel";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";

interface Audit { id: number; createdAt: string; action: string; description?: string; entity?: string; entityId?: string; user?: { nome: string }; }
const actions: Record<string, string> = { create: "Criação", update: "Alteração", approve: "Aprovação", reject: "Rejeição", cancel: "Cancelamento", view: "Consulta", access: "Acesso", error: "Erro", login: "Entrada", logout: "Saída", delete: "Remoção" };
export default function AdminAudit() {
  const [page, setPage] = useState(1); const [action, setAction] = useState("");
  const list = useFeatureData<{ data: Audit[]; total: number; totalPages: number }>(`/admin/audit?page=${page}&action=${action}`, { data: [], total: 0, totalPages: 1 });
  return <FeaturePanel title="Auditoria" description="Histórico de ações do seu município, disponível a todos os seus administradores." loading={list.loading} error={list.error} reload={() => void list.reload()}><div><Label htmlFor="audit-action">Tipo de ação</Label><select id="audit-action" className="block rounded border bg-background p-2" value={action} onChange={(event) => { setAction(event.target.value); setPage(1); }}><option value="">Todas</option>{Object.entries(actions).map(([key, value]) => <option key={key} value={key}>{value}</option>)}</select></div><div className="rounded-xl border bg-card divide-y">{list.data.data.map((item) => <div key={item.id} className="p-3 space-y-1"><p className="text-sm font-medium break-all">{item.description ?? actions[item.action] ?? item.action}</p><p className="text-xs text-muted-foreground">{new Date(item.createdAt).toLocaleString("pt-BR")} · {item.user?.nome ?? "Sistema / visitante"} · {actions[item.action] ?? item.action} · {item.entity}{item.entityId ? ` #${item.entityId}` : ""}</p></div>)}</div><div className="flex items-center gap-3"><Button variant="outline" disabled={page <= 1 || list.loading} onClick={() => setPage(page - 1)}>Anterior</Button><span className="text-sm">{page}/{list.data.totalPages} · {list.data.total} registros</span><Button variant="outline" disabled={page >= list.data.totalPages || list.loading} onClick={() => setPage(page + 1)}>Próxima</Button></div></FeaturePanel>;
}
