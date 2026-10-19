import DisclosureSection from "@/components/DisclosureSection";
import PaginatedContent from "@/components/PaginatedContent";
import { useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Bus } from "lucide-react";
import PageHeader from "@/components/admin/PageHeader";
import CapacityStatus, { PriorityStatus } from "@/components/CapacityStatus";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api } from "@/lib/api";
import { transportDate, tripShift, validTripDate } from "@/lib/tripDate";
import { useLiveRefresh } from "@/hooks/useLiveRefresh";

interface Occupancy { id: number; name: string; capacity: number | null; currentCount: number; schedule: { time: string; type: string }; vehicle?: { plate: string } | null; driver?: { nome: string } | null; passengers: { id: number; user: { nome: string }; pickupPoint?: { name: string } | null; hasPriority: boolean; noPriority: boolean }[]; }
const shifts = ["Manhã", "Tarde", "Noite"];
export default function AdminOccupancy() {
  const [params, setParams] = useSearchParams();
  const dateParam = params.get("date");
  const date = validTripDate(dateParam) ? dateParam : transportDate();
  const [shift, setShift] = useState("");
  const [routes, setRoutes] = useState<Occupancy[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const requestId = useRef(0);
  const load = useCallback(async () => {
    const request = ++requestId.current;
    try { const { data } = await api.get("/admin/occupancy", { params: { date } }); if (request === requestId.current) { setRoutes(data); setError(""); } }
    catch { if (request === requestId.current) setError("Não foi possível carregar a lotação."); }
    finally { if (request === requestId.current) setLoading(false); }
  }, [date]);
  useEffect(() => { setLoading(true); void load(); return () => { requestId.current++; }; }, [load]);
  useLiveRefresh(load);
  const visible = routes.filter((route) => !shift || tripShift(route.schedule.time) === Number(shift));
  return <div className="max-w-6xl mx-auto space-y-5"><PageHeader title="Lotação por rota e turno" icon={Bus} description="Presenças previstas na data selecionada. Os avisos de lotação e de prioridade não impedem a viagem." /><div className="flex flex-wrap gap-4"><div><Label htmlFor="occupancy-date">Data</Label><Input id="occupancy-date" type="date" value={date} onChange={(event) => { if (event.target.value) setParams({ date: event.target.value }); }} /></div><div><Label htmlFor="occupancy-shift">Turno</Label><select id="occupancy-shift" className="block h-10 rounded-md border border-input bg-background px-3" value={shift} onChange={(event) => setShift(event.target.value)}><option value="">Todos</option>{shifts.map((label, index) => <option key={label} value={index}>{label}</option>)}</select></div></div>{error ? <div role="alert"><p>{error}</p><Button onClick={() => void load()}>Tentar novamente</Button></div> : loading ? <p>Carregando...</p> : visible.length === 0 ? <p>Nenhuma rota neste turno.</p> : <div className="grid md:grid-cols-2 gap-4">{<PaginatedContent label="Lotação por rota" resetKey={[date,shift].join("|")} pageSize={4}>{visible.map((route) => <section key={route.id} className=" space-y-3"><p className="text-sm text-muted-foreground">{route.vehicle?.plate ?? "Veículo não definido"} · {route.driver?.nome ?? "Motorista não definido"}</p><CapacityStatus capacity={route.capacity} count={route.currentCount} /><DisclosureSection title={`Passageiros previstos (${route.passengers.length})`}><ul className="space-y-2">{<PaginatedContent list label={`Passageiros: ${route.name}, ${route.schedule.type} ${route.schedule.time}`} resetKey={[date,shift].join("|")} pageSize={4}>{route.passengers.map((passenger) => <li key={passenger.id} className="border-t pt-2 text-sm"><span className="mr-2">{passenger.user.nome}</span><PriorityStatus hasPriority={passenger.hasPriority} noPriority={passenger.noPriority} /><p className="text-muted-foreground">{passenger.pickupPoint?.name ?? "Ponto não informado"}</p></li>)}</PaginatedContent>}</ul></DisclosureSection>{!route.passengers.length && <p className="text-sm text-muted-foreground">Nenhum passageiro previsto.</p>}</section>)}</PaginatedContent>}</div>}</div>;
}
