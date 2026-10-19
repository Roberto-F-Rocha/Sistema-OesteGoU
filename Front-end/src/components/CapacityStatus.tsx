import { Badge } from "@/components/ui/badge";

export function PriorityStatus({ hasPriority, noPriority }: { hasPriority?: boolean; noPriority?: boolean }) {
  if (hasPriority) return <Badge variant="outline" className="border-primary text-primary">Prioridade preservada</Badge>;
  if (noPriority) return <Badge variant="outline" className="border-amber-600 text-amber-700 dark:text-amber-400">Fora da grade · sem prioridade</Badge>;
  return null;
}

export default function CapacityStatus({ capacity, count }: { capacity?: number | null; count: number }) {
  const full = capacity != null && capacity > 0 && count >= capacity;
  const exceeded = full && count > capacity;
  return <div className="space-y-1"><p className={exceeded ? "text-sm font-medium text-destructive" : full ? "text-sm font-medium text-amber-700 dark:text-amber-400" : "text-sm text-muted-foreground"}>{capacity ?? "Capacidade não informada"} lugares / {count} passageiros{exceeded ? " · Capacidade excedida" : full ? " · Lotação máxima" : ""}</p>{full && <p className="text-xs text-muted-foreground">Administração e motorista são avisados. O alerta não cancela a viagem.</p>}</div>;
}
