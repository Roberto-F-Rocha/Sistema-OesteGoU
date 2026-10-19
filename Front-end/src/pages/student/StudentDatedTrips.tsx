import DisclosureSection from "@/components/DisclosureSection";
import PaginatedContent from "@/components/PaginatedContent";
import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { ArrowLeftRight, Bus, Calendar, Clock, MapPin, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { api } from "@/lib/api";
import { transportDate, tripShift, isBeforeTripDeadline, validTripDate } from "@/lib/tripDate";
import { socket } from "@/services/socket";
import { useToast } from "@/hooks/use-toast";
import { useLiveRefresh } from "@/hooks/useLiveRefresh";
import CapacityStatus, { PriorityStatus } from "@/components/CapacityStatus";

interface Point { id: number; name: string; active?: boolean; type?: string; }
interface Route {
  operation?: { suspended: boolean; boardingState: string; unavailable: boolean } | null;
  id: number; name: string; active: boolean;
  schedule: { id: number; time: string; type: "ida" | "volta"; active?: boolean; universityId?: number | null; university?: { name: string } | null };
  points: { pickupPoint: Point }[];
}
interface Trip {
  boarding?: { createdAt: string; method: string } | null;
  operation?: { boardingState: string; suspended: boolean; suspensionReason?: string; unavailable: boolean; unavailableReason?: string; delayMinutes: number; delayNote?: string } | null;
  noPriority: boolean; hasPriority: boolean; weeklyGroupId?: string | null;
  id: number; serviceDate: string; status: "confirmed" | "canceled" | "pending" | "absent";
  departureAt: string; changeDeadline: string; canChange: boolean; changeReason?: string | null; currentCount: number;
  schedule: Route["schedule"]; pickupPoint?: Point | null;
  route?: { name: string; active?: boolean; driver?: { nome: string } | null; vehicle?: { name?: string | null; plate: string; capacity: number } | null } | null;
}
interface Passenger { nome: string; instituicao?: string | null; ponto?: string | null; }
const shifts = ["Manhã", "Tarde", "Noite"];
const selectClass = "flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm";
const errorText = (error: unknown) => (error as { response?: { data?: { error?: string } } })?.response?.data?.error ?? "Não foi possível atualizar suas viagens.";
const dateLabel = (date: string) => new Date(`${date}T12:00:00-03:00`).toLocaleDateString("pt-BR", { weekday: "long", day: "2-digit", month: "long" });

export default function StudentDatedTrips() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedDate = searchParams.get("date");
  const date = validTripDate(requestedDate) ? requestedDate : transportDate();
  const setDate = (value: string) => setSearchParams({ date: value });
  const [trips, setTrips] = useState<Trip[]>([]);
  const [routes, setRoutes] = useState<Route[]>([]);
  const [passengers, setPassengers] = useState<Passenger[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState<Trip | null>(null);
  const [replace, setReplace] = useState(false);
  const [returnOnly, setReturnOnly] = useState(false);
  const [saving, setSaving] = useState(false);
  const [targetShift, setTargetShift] = useState(1);
  const [goingId, setGoingId] = useState("");
  const [returningId, setReturningId] = useState("");
  const [goingPoint, setGoingPoint] = useState("");
  const [returningPoint, setReturningPoint] = useState("");
  const [now, setNow] = useState(Date.now());
  const [qr, setQr] = useState<{ image: string; token: string; serviceDate: string } | null>(null);
  const [qrLoading, setQrLoading] = useState(false);
  const requestId = useRef(0);
  const invalidateRequests = useCallback(() => { requestId.current++; }, []);
  const loadData = useCallback(async (showLoader = false) => {
    const request = ++requestId.current;
    if (showLoader) setLoading(true);
    try {
      const [tripResponse, routeResponse, passengerResponse] = await Promise.all([
        api.get<Trip[]>("/my-trips", { params: { date } }),
        api.get<Route[]>("/routes/available", { params: { date } }),
        api.get<Passenger[]>("/students/my-trip-passengers", { params: { date } }),
      ]);
      if (request !== requestId.current) return;
      setTrips(tripResponse.data); setRoutes(routeResponse.data); setPassengers(passengerResponse.data); setError("");
    } catch (cause) { if (request === requestId.current) setError(errorText(cause)); }
    finally { if (request === requestId.current) setLoading(false); }
  }, [date]);
  useEffect(() => {
    setSelected(null); setQr(null); setReplace(false); void loadData(true);
    const refresh = () => { void loadData(); };
    const events = ["reservation:created", "reservation:canceled", "route:occupancy-updated", "driver:route-updated", "operation:updated"];
    events.forEach((event) => socket.on(event, refresh));
    return () => { invalidateRequests(); events.forEach((event) => socket.off(event, refresh)); };
  }, [loadData, invalidateRequests]);
  useLiveRefresh(loadData);
  useEffect(() => { const timer = window.setInterval(() => setNow(Date.now()), 15000); return () => window.clearInterval(timer); }, []);

  function editable(trip: Trip) { return trip.canChange && !trip.boarding && (!trip.operation || trip.operation.boardingState === "pending") && now <= new Date(trip.changeDeadline).getTime(); }
  async function showQr(trip: Trip) { setQrLoading(true); try { const { data } = await api.get(`/trips/${trip.id}/qr`); setQr(data); } catch (cause) { toast({ title: "QR Code indisponível", description: errorText(cause), variant: "destructive" }); } finally { setQrLoading(false); } }
  function openTrip(trip: Trip) {
    setSelected(trip); setReplace(false); setReturnOnly(false); setTargetShift(Math.min(tripShift(trip.schedule.time) + 1, 2));
    setGoingId(""); setReturningId(""); setGoingPoint(""); setReturningPoint("");
  }
  const universityId = selected?.schedule.universityId ?? trips.find((trip) => trip.schedule.type === "volta" && trip.changeReason !== "plan_removed")?.schedule.universityId;
  const eligible = routes.filter((route) => selected && route.active && !route.operation?.suspended && (!route.operation || route.operation.boardingState === "pending") && (route.schedule.universityId === universityId || (route.schedule.type === "ida" && !route.schedule.universityId)) && isBeforeTripDeadline(date, route.schedule.time, now));
  const going = eligible.find((route) => route.id === Number(goingId));
  const returning = eligible.find((route) => route.id === Number(returningId));
  const points = (route?: Route) => (route?.points ?? []).map((point) => point.pickupPoint).filter((point) => point.active !== false && (!point.type || point.type === route?.schedule.type));
  const chooseRoute = (type: "ida" | "volta", id: string) => {
    const available = points(eligible.find((item) => item.id === Number(id)));
    if (type === "ida") { setGoingId(id); setGoingPoint(available.length === 1 ? String(available[0].id) : ""); setReturningId(""); setReturningPoint(""); }
    else { setReturningId(id); setReturningPoint(available.length === 1 ? String(available[0].id) : ""); }
  };
  const canReplace = returning && (returnOnly || going && returning.schedule.time > going.schedule.time && (points(going).length < 2 || goingPoint)) && (points(returning).length < 2 || returningPoint);

  async function submit(action: "cancel" | "cancel-day" | "restore" | "replace" | "replace-return", trip = selected) {
    if (!trip || saving) return;
    setSaving(true);
    try {
      const payload = action === "replace" || action === "replace-return" ? { action, ...(action === "replace" ? { going: { routeId: Number(goingId), ...(goingPoint ? { pickupPointId: Number(goingPoint) } : {}) } } : {}), returning: { routeId: Number(returningId), ...(returningPoint ? { pickupPointId: Number(returningPoint) } : {}) } } : { action };
      const { data } = await api.patch(`/trips/${trip.id}/attendance`, payload);
      toast({ title: action === "replace-return" ? "Volta alterada para esta data" : action === "replace" ? "Turno alterado para esta data" : action === "restore" ? "Presença restabelecida" : "Ausência registrada", description: data.lockedCount ? `${data.lockedCount} viagem(ns) dentro da última hora foram preservadas. A grade semanal continua igual.` : "Sua grade semanal continua igual." });
      setSelected(null); setReplace(false); await loadData();
    } catch (cause) { toast({ title: "Não foi possível alterar", description: errorText(cause), variant: "destructive" }); }
    finally { setSaving(false); }
  }

  return <div className="max-w-4xl mx-auto space-y-6">
    <div className="flex flex-wrap items-center justify-between gap-4">
      <div><h1 className="text-2xl font-heading font-bold">Minha Viagem</h1><p className="text-sm text-muted-foreground">Sua presença é automática. Avise se não for até 1 hora antes da saída.</p></div>
      <div className="space-y-1"><Label htmlFor="trip-date">Data da viagem</Label><Input id="trip-date" type="date" value={date} disabled={saving} onChange={(event) => { if (event.target.value) setDate(event.target.value); }} /></div>
    </div>
    <p className="text-sm font-medium capitalize flex items-center gap-2"><Calendar className="w-4 h-4" />{dateLabel(date)}</p>
    {error && <div role="alert" className="rounded-xl border border-destructive/30 bg-card p-4"><p className="text-sm text-destructive">{error}</p><Button variant="outline" className="mt-2" onClick={() => void loadData(true)}>Tentar novamente</Button></div>}
    {loading ? <p className="text-sm text-muted-foreground">Carregando viagens...</p> : !error && trips.length === 0 ? <div className="rounded-xl border border-dashed p-8 text-center space-y-3"><Bus className="w-9 h-9 mx-auto text-muted-foreground" /><p>Nenhuma viagem registrada para esta data.</p><Button onClick={() => navigate("/aluno/horarios")}>Ver minha grade semanal</Button></div> : !error && <div className="grid sm:grid-cols-2 gap-4">{<PaginatedContent label="Minhas viagens" resetKey={date} pageSize={4}>{trips.map((trip) => <div key={trip.id} className="rounded-xl border border-border bg-card p-4 space-y-3">
      <div className="flex justify-between gap-3"><h2 className="font-heading font-semibold">{trip.schedule.type === "ida" ? "Ida" : "Volta"} · {trip.schedule.university?.name ?? trip.route?.name}</h2><span className="font-bold text-primary">{trip.schedule.time}</span></div>
      <Badge variant={trip.status === "canceled" ? "destructive" : "secondary"}>{trip.boarding ? "Embarque registrado" : trip.status === "absent" ? "Não embarcou" : trip.status === "canceled" ? "Ausência / viagem cancelada" : "Presença prevista automaticamente"}</Badge>
      {trip.operation?.suspended && <p role="status" className="text-sm text-destructive">Transporte suspenso: {trip.operation.suspensionReason}. Sua grade e suas ausências individuais foram mantidas.</p>}
      {trip.operation?.unavailable && <p className="text-sm text-destructive">{trip.operation.unavailableReason ?? "Viagem indisponível. Consulte a administração."}</p>}
      {trip.operation?.delayNote && <p className="text-sm text-amber-700 dark:text-amber-300">Atraso previsto: {trip.operation.delayMinutes} min · {trip.operation.delayNote}</p>}
      {trip.status === "confirmed" && !trip.boarding && trip.route?.active !== false && trip.schedule.active !== false && !trip.operation?.suspended && trip.operation?.boardingState !== "closed" && date >= transportDate() && <Button variant="outline" disabled={qrLoading} onClick={() => void showQr(trip)}>Apresentar QR Code para embarque</Button>}
      <PriorityStatus hasPriority={trip.hasPriority} noPriority={trip.noPriority} />
      {trip.noPriority && <p className="text-xs text-muted-foreground">Sem prioridade nesta rota, mesmo com vagas. Isso não impede sua viagem.</p>}
      {trip.changeReason === "return_change" && <p className="text-xs text-primary">Somente a volta foi alterada nesta data. A ida e a grade semanal foram mantidas.</p>}
      {trip.changeReason === "shift_change" && <p className="text-xs text-primary">Turno alterado somente para esta data.</p>}
      <p className="text-sm text-muted-foreground flex gap-2"><MapPin className="w-4 h-4 shrink-0" />{trip.pickupPoint?.name ?? trip.route?.name ?? "Ponto não informado"}</p>
      {trip.route?.driver && <p className="text-sm text-muted-foreground">Motorista: {trip.route.driver.nome}</p>}
      {trip.route?.vehicle && <><p className="text-sm text-muted-foreground">{trip.route.vehicle.name ?? "Veículo"} · {trip.route.vehicle.plate}</p><CapacityStatus count={trip.currentCount} capacity={trip.route.vehicle.capacity} /></>}
      {trip.schedule.type === "volta" && <Button variant="outline" disabled={!editable(trip) || saving || trip.changeReason === "plan_removed"} onClick={() => { openTrip(trip); setReturnOnly(true); setReplace(true); }}>Voltar em outro horário</Button>}
      <p className="text-xs text-muted-foreground flex gap-2"><Clock className="w-4 h-4 shrink-0" />{editable(trip) ? `Altere até ${new Date(trip.changeDeadline).toLocaleTimeString("pt-BR", { timeZone: "America/Fortaleza", hour: "2-digit", minute: "2-digit" })}.` : "Prazo de alteração encerrado para esta viagem."}</p>
      {trip.status === "canceled" ? <div className="flex flex-wrap gap-2"><Button variant="outline" disabled={!editable(trip) || saving || trip.changeReason === "plan_removed"} onClick={() => void submit("restore", trip)}>Voltei a poder ir</Button>{tripShift(trip.schedule.time) < 2 && <Button variant="outline" disabled={!editable(trip) || saving || trip.changeReason === "plan_removed"} onClick={() => { openTrip(trip); setReplace(true); }}>Escolher outro turno</Button>}</div> : <Button variant="outline" disabled={!editable(trip) || saving} onClick={() => openTrip(trip)}>Não vou / escolher outro turno</Button>}
      {trip.changeReason === "plan_removed" && <p className="text-xs text-muted-foreground">Horário retirado da grade semanal.</p>}
    </div>)}</PaginatedContent>}</div>}
    {!loading && !error && <DisclosureSection title="Passageiros das minhas viagens"><section className="rounded-xl border border-border bg-card p-4 space-y-3"><h2 className="font-heading font-semibold flex gap-2"><Users className="w-5 h-5" />Alunos nas minhas viagens desta data</h2>{passengers.length ? <PaginatedContent label="Passageiros das minhas viagens" resetKey={date} pageSize={4}>{passengers.map((passenger, index) => <div key={`${passenger.nome}-${index}`} className="border-b last:border-0 py-2 text-sm"><p className="font-medium">{passenger.nome}</p><p className="text-muted-foreground">{passenger.instituicao ?? "Instituição não informada"} · {passenger.ponto ?? "Ponto não informado"}</p></div>)}</PaginatedContent> : <p className="text-sm text-muted-foreground">Nenhum passageiro previsto encontrado.</p>}</section></DisclosureSection>}
    <Dialog open={!!qr} onOpenChange={(open) => { if (!open) setQr(null); }}><DialogContent className="max-w-sm"><DialogHeader><DialogTitle>QR Code de embarque</DialogTitle><DialogDescription>Apresente ao motorista desta viagem em {qr?.serviceDate}. O código não pode ser reutilizado em outro embarque.</DialogDescription></DialogHeader>{qr && <img src={qr.image} width={480} height={480} className="w-full bg-white rounded" alt="QR Code para o motorista registrar este embarque" />}<Button variant="outline" onClick={() => setQr(null)}>Fechar</Button></DialogContent></Dialog>
    <Dialog open={!!selected} onOpenChange={(open) => { if (!open && !saving) { setSelected(null); setReplace(false); } }}><DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto"><DialogHeader><DialogTitle>{replace ? returnOnly ? "Voltar em outro horário" : "Irei em outro turno" : "Como fica sua viagem?"}</DialogTitle><DialogDescription>Alteração somente em {selected?.serviceDate ? dateLabel(selected.serviceDate) : "esta data"}. A grade semanal será mantida. Todas as alterações exigem 1 hora de antecedência.</DialogDescription></DialogHeader>
      {!replace ? <div className="space-y-3"><Button variant="outline" className="w-full" disabled={saving} onClick={() => void submit("cancel")}>Não vou somente nesta viagem</Button><Button variant="outline" className="w-full" disabled={saving} onClick={() => void submit("cancel-day")}>Não irei mais neste dia</Button>{selected && tripShift(selected.schedule.time) < 2 && <Button className="w-full" disabled={saving} onClick={() => setReplace(true)}><ArrowLeftRight className="w-4 h-4 mr-2" />Irei em outro turno</Button>}<p className="text-xs text-muted-foreground">“Não irei mais neste dia” registra ausência nas viagens restantes ainda dentro do prazo; não altera viagens passadas.</p></div> : <div className="space-y-4">
        {!returnOnly && <div className="space-y-2"><Label htmlFor="target-shift">Novo turno de ida</Label><select id="target-shift" className={selectClass} value={targetShift} onChange={(event) => { setTargetShift(Number(event.target.value)); setGoingId(""); setReturningId(""); setGoingPoint(""); setReturningPoint(""); }}>{shifts.map((label, index) => selected && index > tripShift(selected.schedule.time) && <option key={label} value={index}>{label}</option>)}</select></div>}
        {(["ida", "volta"] as const).filter((type) => !returnOnly || type === "volta").map((type) => { const isGoing = type === "ida"; const current = isGoing ? going : returning; const options = eligible.filter((route) => route.schedule.type === type && (isGoing ? tripShift(route.schedule.time) === targetShift : !going || route.schedule.time > going.schedule.time)); return <div key={type} className="space-y-2"><Label htmlFor={`route-${type}`}>Nova {type}</Label><select id={`route-${type}`} className={selectClass} value={isGoing ? goingId : returningId} onChange={(event) => chooseRoute(type, event.target.value)}><option value="">Selecione o horário...</option>{options.map((route) => <option key={route.id} value={route.id}>{route.schedule.time} · {route.name}</option>)}</select>{options.length === 0 && <p className="text-xs text-muted-foreground">Nenhuma rota disponível neste turno com pelo menos 1 hora de antecedência.</p>}{points(current).length > 0 && <><Label htmlFor={`point-${type}`}>Ponto de {type}</Label><select id={`point-${type}`} className={selectClass} value={isGoing ? goingPoint : returningPoint} onChange={(event) => isGoing ? setGoingPoint(event.target.value) : setReturningPoint(event.target.value)}><option value="">Selecione o ponto...</option>{points(current).map((point) => <option key={point.id} value={point.id}>{point.name}</option>)}</select></>}</div>; })}
        <p className="text-xs text-muted-foreground">{returnOnly ? "Escolha a nova volta para a mesma universidade. A ida será mantida, inclusive se você já tiver viajado." : "Escolha uma nova ida e volta para a mesma universidade. Os horários originais precisam continuar dentro do prazo de alteração."}</p>
      </div>}
      <DialogFooter>{replace && <Button variant="outline" disabled={saving} onClick={() => setReplace(false)}>Voltar</Button>}<Button variant="outline" disabled={saving} onClick={() => setSelected(null)}>Fechar</Button>{replace && <Button disabled={!canReplace || saving} onClick={() => void submit(returnOnly ? "replace-return" : "replace")}>{saving ? "Salvando..." : returnOnly ? "Trocar somente a volta" : "Trocar ida e volta nesta data"}</Button>}</DialogFooter>
    </DialogContent></Dialog>
  </div>;
}
