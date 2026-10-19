import { Accessibility, RotateCcw } from "lucide-react";
import { useAppearance } from "@/contexts/AppearanceContext";
import { Button } from "./ui/button";
import { Label } from "./ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "./ui/popover";

export default function DisplayPreferences() {
  const { preferences, update, reset } = useAppearance();
  return <Popover><PopoverTrigger asChild><Button variant="outline" size="icon" aria-label="Acessibilidade do aplicativo" title="Acessibilidade do aplicativo"><Accessibility aria-hidden="true" /></Button></PopoverTrigger>
    <PopoverContent align="end" className="w-80 max-w-[calc(100vw-2rem)] space-y-4" aria-label="Acessibilidade do aplicativo">
      <div><h2 className="font-semibold">Acessibilidade do aplicativo</h2><p className="mt-1 text-sm text-muted-foreground">Ajuste cores, leitura e movimento neste dispositivo. Estes ajustes não alteram sua prioridade no transporte.</p></div>
      <div className="space-y-2"><Label htmlFor="appearance-theme">Modo de cores</Label><select id="appearance-theme" className="form-select" value={preferences.theme} onChange={(event) => update({ theme: event.target.value as typeof preferences.theme })}><option value="system">Padrão do dispositivo</option><option value="light">Claro</option><option value="dark">Escuro</option></select></div>
      <div className="space-y-2"><Label htmlFor="appearance-font">Tamanho do texto</Label><select id="appearance-font" className="form-select" value={preferences.fontSize} onChange={(event) => update({ fontSize: event.target.value as typeof preferences.fontSize })}><option value="normal">Padrão</option><option value="large">Grande</option><option value="larger">Muito grande</option></select></div>
      <label className="flex min-h-11 cursor-pointer items-center justify-between gap-3 text-sm"><span>Mais contraste</span><input type="checkbox" className="h-5 w-5 accent-primary" checked={preferences.contrast} onChange={(event) => update({ contrast: event.target.checked })} /></label>
      <label className="flex min-h-11 cursor-pointer items-center justify-between gap-3 text-sm"><span>Reduzir animações</span><input type="checkbox" className="h-5 w-5 accent-primary" checked={preferences.reducedMotion} onChange={(event) => update({ reducedMotion: event.target.checked })} /></label>
      <Button variant="outline" className="w-full" onClick={reset}><RotateCcw aria-hidden="true" />Restaurar padrão</Button>
    </PopoverContent>
  </Popover>;
}
