import DisclosureSection from "@/components/DisclosureSection";
import PaginatedContent from "@/components/PaginatedContent";
import { useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { api } from "@/lib/api";
import { transportDate, validTripDate } from "@/lib/tripDate";
import { normalizeLocation } from "@/lib/locations";
import { type Run } from "@/lib/operationTypes";
import { useFeatureData, featureError } from "@/hooks/useFeatureData";
import { useToast } from "@/hooks/use-toast";
import FeaturePanel from "@/components/FeaturePanel";
import CapacityStatus, { PriorityStatus } from "@/components/CapacityStatus";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

export default function DriverBoarding() {
  const [params, setParams] = useSearchParams(); const requested = params.get("date"); const date = validTripDate(requested) ? requested : transportDate();
  const runs = useFeatureData<Run[]>(`/operations/runs?date=${date}`, []);
  const [runId, setRunId] = useState(""); const run = runs.data.find((item) => item.id === Number(runId)) ?? runs.data[0];
  const [saving, setSaving] = useState(false); const [scanning, setScanning] = useState(false);
  const [manual, setManual] = useState<number | null>(null); const [reason, setReason] = useState("");
  const [query, setQuery] = useState(""); const [found, setFound] = useState<{ id: number; nome: string; institution?: string }[]>([]);
  const [extraId, setExtraId] = useState(""); const [cameraError, setCameraError] = useState("");
  const [passengerQuery, setPassengerQuery] = useState("");
  const video = useRef<HTMLVideoElement>(null); const controls = useRef<{ stop: () => void } | null>(null); const cameraGeneration = useRef(0);
  const { toast } = useToast();
  const stopCamera = useCallback(() => { cameraGeneration.current++; controls.current?.stop(); }, []);
  useEffect(() => { setManual(null); setFound([]); setExtraId(""); setReason(""); setScanning(false); setCameraError(""); stopCamera(); return stopCamera; }, [run?.id, stopCamera]);
  const usable = run && date === transportDate() && !run.suspended && !run.unavailable;
  async function action(path: string, payload: unknown) {
    setSaving(true);
    try {
      const { data } = await api.post(path, payload);
      if (path.endsWith("/boardings")) runs.setData((current) => current.map((item) => item.id !== data.runId ? item : { ...item, boardedCount: item.boardedCount + 1, passengers: item.passengers.map((passenger) => passenger.id === data.tripId ? { ...passenger, boarding: { createdAt: data.createdAt, method: data.method } } : passenger) }));
      setManual(null); setExtraId(""); setReason(""); setFound([]); await runs.reload(); toast({ title: "Registro salvo" });
    }
    catch (cause) { toast({ title: "Não foi possível registrar", description: featureError(cause), variant: "destructive" }); }
    finally { setSaving(false); }
  }
  async function startCamera() {
    if (!run) return; setCameraError(""); setScanning(true); const generation = ++cameraGeneration.current;
    try {
      const { BrowserQRCodeReader } = await import("@zxing/browser");
      const reader = new BrowserQRCodeReader();
      const scanner = await reader.decodeFromVideoDevice(undefined, video.current!, (result, _error, activeControls) => {
        if (result && generation === cameraGeneration.current) { cameraGeneration.current++; activeControls.stop(); setScanning(false); void action(`/driver/runs/${run.id}/boardings`, { method: "qr", token: result.getText() }); }
      });
      if (generation !== cameraGeneration.current) scanner.stop(); else controls.current = scanner;
    } catch { setCameraError("Não foi possível acessar a câmera. Verifique a permissão e use HTTPS ou localhost. O registro manual continua disponível."); setScanning(false); }
  }
  async function search() {
    if (!run) return;
    try { const { data } = await api.get(`/driver/runs/${run.id}/students`, { params: { q: query } }); setFound(data); }
    catch (cause) { toast({ title: "Não foi possível buscar", description: featureError(cause), variant: "destructive" }); }
  }
  return <FeaturePanel title="Embarque e avisos" description="Operações disponíveis somente na data da viagem e para o motorista escalado." loading={runs.loading} error={runs.error} reload={() => void runs.reload()}>
    <div className="flex flex-wrap gap-3"><div><Label htmlFor="boarding-date">Data</Label><Input id="boarding-date" type="date" value={date} onChange={(event) => { if (event.target.value) setParams({ date: event.target.value }); }} /></div><div className="flex-1"><Label htmlFor="boarding-run">Viagem</Label><select id="boarding-run" className="w-full h-10 rounded border bg-background px-2" value={run?.id ?? ""} onChange={(event) => setRunId(event.target.value)}>{runs.data.map((item) => <option key={item.id} value={item.id}>{item.route.schedule.time} · {item.route.schedule.type} · {item.route.name}</option>)}</select></div></div>
    {!runs.loading && !run && <p>Nenhuma viagem atribuída nesta data.</p>}
    {run && <><section className="rounded-xl border bg-card p-4 space-y-3"><h2 className="font-semibold">{run.route.name} · {run.route.schedule.time}</h2><p className="text-sm">Veículo: {run.vehicle?.plate ?? "Não definido"} · {run.boardedCount} embarcaram</p><CapacityStatus capacity={run.vehicle?.capacity} count={run.currentCount} />{run.suspended && <p className="text-destructive">Suspensa: {run.suspensionReason}</p>}{run.unavailable && <p className="text-destructive">{run.unavailableReason ?? "Viagem indisponível. Aguarde a administração."}</p>}<p className="text-sm">{run.boardingState === "pending" ? "Embarque não iniciado" : run.boardingState === "open" ? "Embarque aberto" : "Embarque encerrado"}</p><div className="flex flex-wrap gap-2"><Button disabled={!usable || saving || run.boardingState !== "pending"} onClick={() => void action(`/driver/runs/${run.id}/boarding-state`, { action: "open" })}>Abrir embarque</Button><Button variant="outline" disabled={date !== transportDate() || run.suspended || saving || run.boardingState !== "open"} onClick={() => { if (window.confirm("Encerrar o embarque? Os passageiros previstos sem registro serão marcados como não embarcaram.")) void action(`/driver/runs/${run.id}/boarding-state`, { action: "close" }); }}>Encerrar embarque</Button><Button variant="outline" disabled={!usable || saving || scanning || run.boardingState !== "open"} onClick={() => void startCamera()}>Ler QR Code pela câmera</Button>{scanning && <Button variant="outline" onClick={() => { cameraGeneration.current++; controls.current?.stop(); setScanning(false); }}>Parar câmera</Button>}</div><video ref={video} muted playsInline className={scanning ? "w-full max-w-md rounded-lg" : "hidden"} />{cameraError && <p role="alert" className="text-sm text-destructive">{cameraError}</p>}</section>
      <section className="rounded-xl border bg-card p-4 space-y-3"><h2 className="font-semibold">Passageiros</h2><Label htmlFor="passenger-list-search">Buscar na lista desta viagem</Label><Input id="passenger-list-search" value={passengerQuery} onChange={(event) => setPassengerQuery(event.target.value)} placeholder="Digite o nome do aluno" />{<PaginatedContent label="Passageiros" resetKey={[passengerQuery,run.id].join("|")} pageSize={10}>{run.passengers.filter((passenger) => normalizeLocation(passenger.user.nome).includes(normalizeLocation(passengerQuery))).map((passenger) => <div key={passenger.id} className="border-t pt-3 space-y-1"><p className="font-medium">{passenger.user.nome}</p><PriorityStatus hasPriority={passenger.hasPriority} noPriority={passenger.noPriority} />{passenger.user.accessibilityNeeds && <p className="text-sm text-muted-foreground">Apoio: {passenger.user.accessibilityNeeds}</p>}<p className="text-sm">{passenger.boarding ? `Embarcou · ${new Date(passenger.boarding.createdAt).toLocaleTimeString("pt-BR")} · ${passenger.boarding.method === "qr" ? "QR Code" : "Manual"}` : passenger.status === "canceled" ? "Ausência informada / viagem cancelada" : passenger.status === "absent" ? "Não embarcou" : "Previsto"}</p>{!passenger.boarding && passenger.status === "confirmed" && <Button variant="outline" size="sm" disabled={!usable || saving || run.boardingState !== "open"} onClick={() => { setManual(passenger.id); setExtraId(""); setReason(""); }}>Registrar pela lista</Button>}</div>)}</PaginatedContent>}{manual && <div className="space-y-2 border rounded p-3"><Label htmlFor="manual-reason">Justificativa obrigatória para registro manual</Label><Textarea id="manual-reason" value={reason} maxLength={500} onChange={(event) => setReason(event.target.value)} /><Button disabled={reason.trim().length < 5 || saving} onClick={() => void action(`/driver/runs/${run.id}/boardings`, { method: "manual", tripId: manual, justification: reason })}>Confirmar embarque manual</Button></div>}</section>
      <DisclosureSection title="Incluir aluno sem agendamento"><section className=" space-y-3"><p className="text-sm text-muted-foreground">Inclusão somente nesta viagem. Sem prioridade fora da grade; prioridades de acessibilidade são preservadas.</p><Label htmlFor="extra-student-search">Nome (mínimo 3 caracteres) ou e-mail completo</Label><div className="flex gap-2"><Input id="extra-student-search" value={query} onChange={(event) => setQuery(event.target.value)} /><Button variant="outline" disabled={!usable || run.boardingState !== "open" || query.trim().length < 3 || saving} onClick={() => void search()}>Buscar</Button></div>{found.map((user) => <label key={user.id} className="flex gap-2 text-sm"><input type="radio" name="extra-student" checked={extraId === String(user.id)} onChange={() => { setExtraId(String(user.id)); setManual(null); setReason(""); }} />{user.nome} · {user.institution}</label>)}{extraId && <><Label htmlFor="extra-reason">Justificativa da inclusão e do embarque</Label><Textarea id="extra-reason" value={reason} maxLength={500} onChange={(event) => setReason(event.target.value)} /><Button disabled={!usable || run.boardingState !== "open" || saving || reason.trim().length < 5} onClick={() => void action(`/driver/runs/${run.id}/boardings`, { method: "manual", userId: Number(extraId), justification: reason })}>Incluir e registrar embarque</Button></>}</section></DisclosureSection>
      <DisclosureSection title="Informar atraso ou previsão de saída"><form className=" space-y-3" onSubmit={(event) => { event.preventDefault(); const form = new FormData(event.currentTarget); void action(`/operations/runs/${run.id}/delay`, { delayMinutes: Number(form.get("minutes")), note: form.get("note") }); }}><Label htmlFor="delay-minutes">Minutos de atraso previstos</Label><Input id="delay-minutes" name="minutes" type="number" min={0} max={720} defaultValue={run.delayMinutes} required /><Label htmlFor="delay-note">Mensagem</Label><Textarea id="delay-note" name="note" minLength={5} maxLength={500} required /><Button disabled={!usable || run.boardingState === "closed" || saving}>Avisar passageiros e administração</Button></form></DisclosureSection>
    </>}
  </FeaturePanel>;
}
