import { type ReactNode } from "react";
import { Button } from "@/components/ui/button";

export default function FeaturePanel({ title, description, loading, error, reload, children, headingLevel = 1 }: { title: string; description?: string; loading?: boolean; error?: string; reload?: () => void; children: ReactNode; headingLevel?: 1 | 2 }) {
  const Heading = headingLevel === 2 ? "h2" : "h1";
  return <div className="max-w-6xl mx-auto space-y-5"><div className="flex flex-col gap-4 border-b pb-5 sm:flex-row sm:items-start sm:justify-between"><div><Heading className="text-2xl font-heading font-bold">{title}</Heading>{description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}</div>{reload && <Button variant="outline" className="self-start shrink-0" onClick={reload}>Atualizar</Button>}</div>{error && <p role="alert" className="rounded-lg border border-destructive/30 p-3 text-sm text-destructive">{error}</p>}{loading && <p role="status" className="rounded-xl border bg-card p-5 text-sm text-muted-foreground">Carregando...</p>}{children}</div>;
}
