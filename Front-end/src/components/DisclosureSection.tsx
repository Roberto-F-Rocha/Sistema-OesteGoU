import { type ReactNode } from "react";
import { ChevronDown } from "lucide-react";

export default function DisclosureSection({ title, description, children, open = false, className = "" }: { title: string; description?: string; children: ReactNode; open?: boolean; className?: string }) {
  return <details open={open || undefined} className={`group rounded-xl border bg-card ${className}`}><summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 rounded-xl px-4 py-4 font-semibold marker:hidden [&::-webkit-details-marker]:hidden"><span>{title}{description && <span className="mt-1 block text-sm font-normal text-muted-foreground">{description}</span>}</span><ChevronDown aria-hidden="true" className="h-5 w-5 shrink-0 transition-transform group-open:rotate-180" /></summary><div className="border-t p-4">{children}</div></details>;
}
