import { useState } from "react";
import { FileText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api } from "@/lib/api";
import { featureError } from "@/hooks/useFeatureData";
import { listProtectedDocuments } from "@/lib/protectedFile";

interface Document { id: number; type: string; fileName: string; status: string; createdAt: string }
export default function DriverDocuments({ userId, name }: { userId: number; name: string }) {
  const [open, setOpen] = useState(false); const [documents, setDocuments] = useState<Document[]>([]);
  const [busy, setBusy] = useState(false); const [error, setError] = useState(""); const [loading, setLoading] = useState(false);
  async function load() {
    setLoading(true); setError("");
    try { setDocuments(await listProtectedDocuments<Document>({ userId })); }
    catch (cause) { setError(featureError(cause)); }
    finally { setLoading(false); }
  }
  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); const form = event.currentTarget; const body = new FormData(form); const file = body.get("file");
    if (!(file instanceof File) || !file.size || file.size > 8 * 1024 * 1024) { setError("Selecione PDF ou imagem de até 8 MB."); return; }
    setBusy(true); setError("");
    try { await api.post(`/admin/users/${userId}/documents`, body); form.reset(); await load(); }
    catch (cause) { setError(featureError(cause)); }
    finally { setBusy(false); }
  }
  async function download(document: Document) {
    try {
      const response = await api.get(`/documents/${document.id}/download`, { responseType: "blob" });
      const url = URL.createObjectURL(response.data); const anchor = window.document.createElement("a"); anchor.href = url; anchor.download = document.fileName; anchor.click(); window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (cause) { setError(featureError(cause)); }
  }
  return <><Button size="sm" variant="outline" aria-label={`Documentos de ${name}`} onClick={() => { setOpen(true); void load(); }}><FileText className="w-4 h-4 mr-1" />Documentos</Button>
    <Dialog open={open} onOpenChange={(value) => { if (!busy) setOpen(value); }}><DialogContent className="max-h-[90vh] overflow-y-auto"><DialogHeader><DialogTitle>Documentos de {name}</DialogTitle><DialogDescription>Atualize CNH, foto ou documentos gerais. Os arquivos anteriores permanecem no histórico.</DialogDescription></DialogHeader>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <form onSubmit={(event) => void save(event)} className="space-y-3">
        <Label htmlFor={`driver-document-type-${userId}`}>Tipo</Label><select id={`driver-document-type-${userId}`} name="type" className="w-full rounded border bg-background p-2"><option value="driver_license">CNH</option><option value="general">Documento geral</option><option value="profile_photo">Foto de perfil</option></select>
        <Label htmlFor={`driver-document-file-${userId}`}>Arquivo (até 8 MB)</Label><Input id={`driver-document-file-${userId}`} type="file" name="file" accept="image/png,image/jpeg,image/webp,application/pdf" required />
        <Button disabled={busy || loading}>{busy ? "Enviando..." : "Salvar documento do motorista"}</Button>
      </form>
      <div className="space-y-2"><h3 className="font-semibold">Histórico</h3>{loading ? <p>Carregando...</p> : documents.length === 0 ? <p className="text-sm text-muted-foreground">Nenhum documento.</p> : documents.map((document) => <div key={document.id} className="border-t pt-2 text-sm"><p className="break-all">{document.fileName}</p><p className="text-muted-foreground">{document.type === "driver_license" ? "CNH" : document.type === "profile_photo" ? "Foto" : "Documento"} · {new Date(document.createdAt).toLocaleString("pt-BR")}</p><Button variant="ghost" size="sm" onClick={() => void download(document)}>Baixar documento</Button></div>)}</div>
    </DialogContent></Dialog>
  </>;
}
