import PaginatedContent from "@/components/PaginatedContent";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { motion } from "framer-motion";
import { AlertCircle, CheckCircle, GraduationCap, Mail, Phone, Search, Users, XCircle } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { api } from "@/lib/api";
import { transportDate, validTripDate } from "@/lib/tripDate";
import { useLiveRefresh } from "@/hooks/useLiveRefresh";
import { useToast } from "@/hooks/use-toast";
import { socket } from "@/services/socket";
import CapacityStatus, { PriorityStatus } from "@/components/CapacityStatus";
import { tripShift } from "@/lib/tripDate";

type Trip = "ida" | "volta";
type ReservationStatus = "pending" | "confirmed" | "canceled" | "absent";
type Filter = "all" | ReservationStatus;

interface StudentRow {
  noPriority?: boolean;
  hasPriority?: boolean;
  reservationId: number;
  status: ReservationStatus;
  routeId: number;
  routeName: string;
  scheduleType: "ida" | "volta";
  scheduleTime: string;
  pickupPoint?: string | null;
  user: {
    id: number;
    nome: string;
    email?: string | null;
    phone?: string | null;
    institution?: string | null;
    accessibilityNeeds?: string | null;
  };
}


function getStatusInfo(status: ReservationStatus) {
  if (status === "confirmed") return { icon: CheckCircle, color: "text-success", label: "Presença prevista" };
  if (status === "pending") return { icon: AlertCircle, color: "text-warning", label: "Pendente" };
  if (status === "canceled") return { icon: XCircle, color: "text-destructive", label: "Não vai" };
  return { icon: XCircle, color: "text-destructive", label: "Ausente" };
}

export default function DriverStudents() {
  const { toast } = useToast();
  const [trip, setTrip] = useState<Trip>("ida");
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedDate = searchParams.get("date");
  const date = validTripDate(requestedDate) ? requestedDate : transportDate();
  const setDate = (value: string) => setSearchParams({ date: value });
  const [rows, setRows] = useState<StudentRow[]>([]);
  const [routeCounts, setRouteCounts] = useState<{ id: number; name: string; currentCount: number; capacity: number | null; schedule: { time: string; type: string } }[]>([]);
  const [loading, setLoading] = useState(true);
  const requestId = useRef(0);
  const invalidateRequests = useCallback(() => { requestId.current++; }, []);

  const loadStudents = useCallback(async (showLoader = true) => {
    const request = ++requestId.current;
    try {
      if (showLoader) setLoading(true);
      const { data } = await api.get("/driver/routes", { params: { date } });
      if (request !== requestId.current) return;
      setRouteCounts(data ?? []);
      const parsedRows: StudentRow[] = [];

      (data ?? []).forEach((route: any) => {
        (route.reservations ?? []).forEach((reservation: any) => {
          parsedRows.push({
            reservationId: reservation.id,
            status: reservation.status,
            routeId: route.id,
            routeName: route.name,
            scheduleType: route.schedule?.type ?? "ida",
            scheduleTime: route.schedule?.time ?? "--:--",
            pickupPoint: reservation.pickupPoint?.name ?? route.points?.[0]?.pickupPoint?.name ?? null,
            user: reservation.user,
            noPriority: reservation.noPriority,
            hasPriority: reservation.hasPriority,
          });
        });
      });

      setRows(parsedRows);
    } catch {
      if (request !== requestId.current) return;
      toast({
        title: "Erro ao carregar alunos",
        description: "Não foi possível buscar os alunos das suas rotas.",
        variant: "destructive",
      });
    } finally {
      if (request === requestId.current) setLoading(false);
    }
  }, [date, toast]);
  useLiveRefresh(() => loadStudents(false));

  useEffect(() => {
    loadStudents();

    const refresh = () => loadStudents(false);
    socket.on("driver:route-updated", refresh);
    socket.on("route:occupancy-updated", refresh);
    socket.on("reservation:created", refresh);
    socket.on("reservation:canceled", refresh);
    socket.on("driver:attendance-changed", refresh);

    return () => {
      invalidateRequests();
      socket.off("driver:route-updated", refresh);
      socket.off("route:occupancy-updated", refresh);
      socket.off("reservation:created", refresh);
      socket.off("reservation:canceled", refresh);
      socket.off("driver:attendance-changed", refresh);
    };
  }, [loadStudents, invalidateRequests]);

  const filtered = useMemo(() => rows.filter((row) => {
    if (row.scheduleType !== trip) return false;
    if (filter !== "all" && row.status !== filter) return false;
    if (!query.trim()) return true;

    const normalized = query.toLowerCase();
    return (
      row.user.nome.toLowerCase().includes(normalized) ||
      (row.user.institution ?? "").toLowerCase().includes(normalized) ||
      row.routeName.toLowerCase().includes(normalized)
    );
  }), [rows, trip, filter, query]);

  const tripRows = useMemo(() => rows.filter((row) => row.scheduleType === trip), [rows, trip]);
  const counts = {
    all: tripRows.length,
    confirmed: tripRows.filter((row) => row.status === "confirmed").length,
    pending: tripRows.filter((row) => row.status === "pending").length,
    canceled: tripRows.filter((row) => row.status === "canceled").length,
    absent: tripRows.filter((row) => row.status === "absent").length,
  };

  const filterOptions: { value: Filter; label: string }[] = [
    { value: "all", label: "Todos" },
    { value: "confirmed", label: "Presença prevista" },
    { value: "canceled", label: "Não vão" },
    { value: "absent", label: "Ausentes" },
  ];

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-heading font-bold text-foreground flex items-center gap-2">
          <Users className="w-6 h-6 text-primary" /> Alunos
        </h1>
        <p className="text-muted-foreground text-sm">Presenças previstas e ausências nas suas rotas para a data selecionada.</p>
        <label className="block text-sm mt-3">Data da viagem<Input type="date" value={date} onChange={(event) => { if (event.target.value) setDate(event.target.value); }} className="mt-1 w-fit" /></label>
      </div>

      {!loading && <div className="grid sm:grid-cols-2 gap-3">{routeCounts.map((route) => <div key={route.id} className="rounded-xl border bg-card p-3 space-y-1"><p className="text-sm font-medium">{route.name} · {["Manhã", "Tarde", "Noite"][tripShift(route.schedule.time)]} · {route.schedule.type} {route.schedule.time}</p><CapacityStatus count={route.currentCount} capacity={route.capacity} /></div>)}</div>}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        {[
          { label: "Total", value: counts.all, color: "text-foreground", icon: Users },
          { label: "Presença prevista", value: counts.confirmed, color: "text-success", icon: CheckCircle },
          { label: "Não vão", value: counts.canceled, color: "text-destructive", icon: XCircle },
          { label: "Ausentes", value: counts.absent, color: "text-destructive", icon: XCircle },
        ].map((item, index) => {
          const Icon = item.icon;
          return (
            <motion.div key={item.label} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: index * 0.04 }} className="bg-card border border-border rounded-xl p-3">
              <div className="flex items-center justify-between">
                <span className="text-xs text-muted-foreground">{item.label}</span>
                <Icon className={`w-4 h-4 ${item.color}`} />
              </div>
              <p className={`text-2xl font-heading font-bold mt-1 ${item.color}`}>{item.value}</p>
            </motion.div>
          );
        })}
      </div>

      <div className="flex flex-col sm:flex-row gap-3 sm:items-center sm:justify-between">
        <div role="group" aria-label="Sentido da viagem" className="inline-flex rounded-xl border bg-card p-1"><Button variant={trip === "ida" ? "default" : "ghost"} aria-pressed={trip === "ida"} onClick={() => setTrip("ida")}>Ida</Button><Button variant={trip === "volta" ? "default" : "ghost"} aria-pressed={trip === "volta"} onClick={() => setTrip("volta")}>Volta</Button></div>
        <div className="relative w-full sm:max-w-xs">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Buscar aluno, instituição..." className="pl-9" />
        </div>
      </div>

      <div className="flex gap-2 flex-wrap">
        {filterOptions.map((option) => (
          <button
            key={option.value}
            type="button"
            onClick={() => setFilter(option.value)}
            className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-colors ${filter === option.value ? "bg-primary text-primary-foreground border-primary" : "bg-card text-muted-foreground border-border hover:text-foreground"}`}
          >
            {option.label}
          </button>
        ))}
      </div>

      <div className="bg-card border border-border rounded-xl overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-sm text-muted-foreground">Carregando alunos...</div>
        ) : filtered.length === 0 ? (
          <div className="p-8 text-center text-sm text-muted-foreground">Nenhum aluno encontrado com esses filtros.</div>
        ) : (
          <ul className="divide-y divide-border">
            {<PaginatedContent list label="Passageiros" resetKey={[query,trip,filter].join("|")} pageSize={4}>{filtered.map((row, index) => {
              const { icon: StatusIcon, color, label } = getStatusInfo(row.status);

              return (
                <motion.li key={`${row.routeId}-${row.reservationId}`} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: Math.min(index, 5) * 0.02 }} className="p-4 flex items-center gap-3 hover:bg-muted/20 transition-colors">
                  <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center shrink-0">
                    <GraduationCap className="w-5 h-5 text-primary" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="font-medium text-foreground truncate">{row.user.nome}</p>
                      <PriorityStatus hasPriority={row.hasPriority} noPriority={row.noPriority} />
                      {row.user.accessibilityNeeds && <p className="text-sm text-muted-foreground whitespace-pre-wrap">Apoio: {row.user.accessibilityNeeds}</p>}
                      <Badge variant="secondary" className="text-xs py-0">{row.user.institution ?? "Instituição não informada"}</Badge>
                    </div>
                    <p className="text-xs text-muted-foreground truncate">{row.routeName} • {row.scheduleTime} • {row.pickupPoint ?? "Ponto não informado"}</p>
                    <div className="flex items-center gap-3 mt-1 text-xs text-muted-foreground">
                      {row.user.phone && <span className="flex items-center gap-1"><Phone className="w-3 h-3" /> {row.user.phone}</span>}
                      {row.user.email && <span className="hidden sm:flex items-center gap-1"><Mail className="w-3 h-3" /> {row.user.email}</span>}
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className={`flex items-center gap-1.5 ${color}`}>
                      <StatusIcon className="w-4 h-4" />
                      <span className="text-xs font-medium hidden sm:inline">{label}</span>
                    </div>
                  </div>
                </motion.li>
              );
            })}</PaginatedContent>}
          </ul>
        )}
      </div>


    </div>
  );
}
