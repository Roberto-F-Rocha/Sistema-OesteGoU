import { Loader2 } from "lucide-react";
export default function PageLoading({ embedded = false }: { embedded?: boolean }) {
  const Wrapper = embedded ? "div" : "main";
  return <Wrapper className={embedded ? "mx-auto max-w-6xl rounded-2xl border bg-card p-8" : "flex min-h-screen items-center justify-center bg-background p-6"} aria-busy="true">
    <div role="status" className="flex items-center gap-3 text-sm text-muted-foreground"><Loader2 aria-hidden="true" className="h-5 w-5 animate-spin text-primary" /><span>Carregando página…</span></div>
  </Wrapper>;
}
