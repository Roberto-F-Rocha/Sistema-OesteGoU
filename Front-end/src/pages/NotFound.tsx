import { ArrowLeft, Home } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import PublicLayout from "@/components/PublicLayout";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  const navigate = useNavigate();
  return <PublicLayout><section className="space-y-5 rounded-2xl border bg-card p-6 sm:p-8"><p className="text-sm font-semibold text-primary">Erro 404</p><h1 className="text-3xl font-semibold">Página não encontrada</h1><p className="text-muted-foreground">O endereço pode ter mudado ou estar incompleto. Volte à página anterior ou comece pelo início.</p><div className="flex flex-wrap gap-3"><Button onClick={() => navigate(-1)} variant="outline"><ArrowLeft aria-hidden="true" />Voltar</Button><Button asChild><Link to="/"><Home aria-hidden="true" />Ir para o início</Link></Button></div></section></PublicLayout>;
}
