import { useEffect, useState } from "react";
import Autocomplete, { type Suggestion } from "./Autocomplete";
import { normalizeLocation } from "@/lib/locations";

export default function SearchSelect({ id, name, label, value, onChange, options, required = false, disabled = false, hint }: { id?: string; name?: string; label: string; value: string; onChange: (value: string) => void; options: Suggestion[]; required?: boolean; disabled?: boolean; hint?: string }) {
  const [query, setQuery] = useState<string | undefined>();
  useEffect(() => { if (value) setQuery(undefined); }, [value]);
  const selected = options.find((option) => option.value === value);
  const displayed = query ?? selected?.label ?? "";
  const filtered = options.filter((option) => normalizeLocation(`${option.label} ${option.description ?? ""}`).includes(normalizeLocation(query ?? ""))).slice(0, 30);
  return <><Autocomplete id={id} label={label} value={displayed} options={filtered} required={required} disabled={disabled} hint={hint} placeholder="Digite para buscar e selecione"
    emptyMessage="Nenhuma opção encontrada. Tente outro nome."
    validationMessage={displayed && !value ? "Selecione uma opção da lista." : ""}
    onChange={(text) => { setQuery(text); const exact = options.filter((option) => normalizeLocation(option.label) === normalizeLocation(text)); onChange(exact.length === 1 ? exact[0].value : ""); }}
    onSelect={(option) => { setQuery(undefined); onChange(option.value); }} />{name && <input type="hidden" name={name} value={value} />}</>;
}
