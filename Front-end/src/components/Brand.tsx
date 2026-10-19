import { Link } from "react-router-dom";
import { cn } from "@/lib/utils";
export default function Brand({ inverse = false, subtitle = "Transporte universitário", to = "/" }: { inverse?: boolean; subtitle?: string; to?: string }) {
  return <Link to={to} className="inline-flex min-w-0 items-center gap-3 rounded-lg" aria-label="OesteGoU — início">
    <img src="/icons/icon-192.png" alt="" width="44" height="44" className="h-11 w-11 shrink-0 rounded-xl bg-white object-cover shadow-sm" />
    <span className="min-w-0"><span className={cn("block text-lg font-bold tracking-tight", inverse ? "text-white" : "text-foreground")}>Oeste<span className={inverse ? "text-sky-300" : "text-primary"}>GoU</span></span><span className={cn("block truncate text-xs", inverse ? "text-slate-300" : "text-muted-foreground")}>{subtitle}</span></span>
  </Link>;
}
