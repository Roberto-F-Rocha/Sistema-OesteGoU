import { useState } from "react";
import { Check, HandHeart, ShieldCheck } from "lucide-react";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import DisclosureSection from "./DisclosureSection";

const categories = [
  { value: "pcd", label: "Pessoa com deficiência (PCD)" },
  { value: "reduced_mobility", label: "Mobilidade reduzida", hint: "Temporária ou permanente" },
  { value: "pregnant", label: "Gestante" },
  { value: "elderly", label: "Pessoa idosa" },
  { value: "other_accessibility", label: "Outra necessidade de apoio" },
];
const suggestions = ["Auxílio para embarcar e desembarcar.", "Espaço para cadeira de rodas.", "Mais tempo para embarcar.", "Orientação para encontrar o veículo.", "Comunicação por escrito.", "Apoio para guardar um dispositivo de mobilidade."];
export interface AccessibilityData { accessibilityCategories: string[]; accessibilityNeeds: string; }

export default function AccessibilityFields({ value, onChange, disabled = false, id = "accessibility" }: { value: AccessibilityData; onChange: (value: AccessibilityData) => void; disabled?: boolean; id?: string }) {
  const [expanded, setExpanded] = useState(value.accessibilityCategories.length > 0);
  const visible = expanded || value.accessibilityCategories.length > 0;
  function toggleSuggestion(text: string) {
    const exists = value.accessibilityNeeds.includes(text);
    const next = exists ? value.accessibilityNeeds.replace(text, "").replace(/ {2,}/g, " ").trim() : [value.accessibilityNeeds.trim(), text].filter(Boolean).join(" ");
    if (next.length <= 600) onChange({ ...value, accessibilityNeeds: next });
  }
  return <fieldset disabled={disabled} className="min-w-0 space-y-5">
    <legend className="sr-only">Apoio e prioridade no transporte</legend>
    <div className="rounded-xl border bg-primary/5 p-4"><div className="flex items-start gap-3"><HandHeart aria-hidden="true" className="mt-1 h-6 w-6 shrink-0 text-primary" /><div><p className="font-semibold">Como podemos facilitar sua viagem?</p><p className="mt-1 text-sm text-muted-foreground">Informe somente o apoio de que precisa no transporte. É opcional e pode ser atualizado depois.</p></div></div></div>
    <div className="flex flex-wrap gap-2"><button type="button" aria-pressed={visible} aria-expanded={visible} aria-controls={`${id}-options`} onClick={() => setExpanded(true)} className={`min-h-11 rounded-lg border px-4 py-2 text-sm font-medium ${visible ? "border-primary bg-primary/10 text-primary" : "border-input bg-card"}`}>Informar apoio ou prioridade</button>{!value.accessibilityCategories.length && <button type="button" aria-pressed={!visible} onClick={() => setExpanded(false)} className={`min-h-11 rounded-lg border px-4 py-2 text-sm ${!visible ? "border-primary bg-primary/10 text-primary" : "border-input bg-card"}`}>Agora não</button>}</div>
    <div id={`${id}-options`} hidden={!visible} className="space-y-5">
      <fieldset className="space-y-3"><legend className="mb-2 font-semibold">Situações de prioridade</legend><p className="text-sm text-muted-foreground">Você pode selecionar mais de uma opção.</p><div className="grid gap-2 sm:grid-cols-2">{categories.map((option) => <label key={option.value} className={`flex min-h-14 cursor-pointer items-center gap-3 rounded-xl border p-3 text-sm ${value.accessibilityCategories.includes(option.value) ? "border-primary bg-primary/5" : "border-border bg-card"}`}><input type="checkbox" className="h-5 w-5 shrink-0 accent-primary" checked={value.accessibilityCategories.includes(option.value)} onChange={(event) => onChange({ ...value, accessibilityCategories: event.target.checked ? [...value.accessibilityCategories, option.value] : value.accessibilityCategories.filter((item) => item !== option.value) })} /><span><span className="block font-medium">{option.label}</span>{option.hint && <span className="text-xs text-muted-foreground">{option.hint}</span>}</span></label>)}</div></fieldset>
      {value.accessibilityCategories.length > 0 && <>
        <div className="space-y-3"><p className="font-semibold">O que ajuda no seu embarque?</p><p className="text-sm text-muted-foreground">Selecione sugestões ou escreva com suas palavras.</p><div role="group" aria-label="Sugestões de apoio na viagem" className="flex flex-wrap gap-2">{suggestions.map((text) => { const selected = value.accessibilityNeeds.includes(text); return <button key={text} type="button" aria-pressed={selected} disabled={!selected && value.accessibilityNeeds.length + text.length + 1 > 600} onClick={() => toggleSuggestion(text)} className={`inline-flex min-h-11 items-center gap-2 rounded-lg border px-3 py-2 text-left text-sm disabled:opacity-50 ${selected ? "border-primary bg-primary/10 text-primary" : "border-input bg-card"}`}>{selected && <Check aria-hidden="true" className="h-4 w-4 shrink-0" />}{text.replace(/\.$/, "")}</button>; })}</div><Label htmlFor={`${id}-needs`}>Orientações para a equipe (opcional)</Label><Textarea id={`${id}-needs`} maxLength={600} rows={4} value={value.accessibilityNeeds} onChange={(event) => onChange({ ...value, accessibilityNeeds: event.target.value })} aria-describedby={`${id}-privacy ${id}-count`} placeholder="Ex.: preciso de ajuda na escada e prefiro receber orientações por escrito." /><div className="flex justify-between gap-3 text-xs text-muted-foreground"><span id={`${id}-privacy`}>Não informe diagnósticos, laudos ou detalhes médicos.</span><span id={`${id}-count`}>{value.accessibilityNeeds.length}/600</span></div></div>
        <p role="status" className="flex items-start gap-2 rounded-xl bg-primary/5 p-3 text-sm"><ShieldCheck aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0 text-primary" />Sua prioridade permanece em qualquer turno, inclusive ao trocar a ida ou a volta.</p>
      </>}
    </div>
    <DisclosureSection title="Quem pode ver estas informações?"><p className="text-sm text-muted-foreground">Você e a administração do seu município podem consultar o cadastro. Nas viagens que conduz, o motorista recebe somente a indicação de prioridade e as orientações de apoio. Estas informações não alteram as cores, o texto ou os controles do aplicativo.</p></DisclosureSection>
  </fieldset>;
}
