import { ArrowLeft, LucideIcon } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";

interface Props {
  title: string;
  description?: string;
  icon?: LucideIcon;
  backTo?: string;
  actions?: React.ReactNode;
}

export default function PageHeader({ title, description, icon: Icon, backTo = "/admin", actions }: Props) {
  const navigate = useNavigate();
  return (
    <div className="flex flex-col gap-5 border-b border-border pb-6 sm:flex-row sm:items-start sm:justify-between">
      <div className="flex min-w-0 items-start gap-3">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={() => navigate(backTo)}
          aria-label="Voltar"
          className="mt-0.5 shrink-0 rounded-xl border bg-card"
        >
          <ArrowLeft className="w-5 h-5" />
        </Button>
        <div className="min-w-0">
          <h1 className="flex items-center gap-2.5 text-2xl font-semibold text-foreground">
            {Icon ? <Icon aria-hidden="true" className="h-6 w-6 shrink-0 text-primary" /> : null}
            <span>{title}</span>
          </h1>
          {description ? (
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted-foreground">{description}</p>
          ) : null}
        </div>
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}
