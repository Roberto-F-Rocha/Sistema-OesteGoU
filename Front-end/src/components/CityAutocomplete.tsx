import { useEffect, useState } from "react";
import Autocomplete from "./Autocomplete";
import { api } from "@/lib/api";
import { type CityOption } from "@/lib/locations";

interface Props { id?: string; name?: string; label?: string; value: string; state?: string; onChange: (value: string) => void; onSelect: (city: CityOption) => void; required?: boolean; disabled?: boolean; readOnly?: boolean; hint?: string; }
export default function CityAutocomplete({ label = "Cidade", state, onSelect, ...props }: Props) {
  const [cities, setCities] = useState<CityOption[]>([]);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (props.readOnly || props.disabled) return;
    let active = true;
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      setLoading(true); setFailed(false);
      api.get<CityOption[]>("/locations/cities", { params: { q: props.value, state }, signal: controller.signal })
        .then(({ data }) => { if (active) setCities(data); })
        .catch(() => { if (active) { setCities([]); setFailed(true); } })
        .finally(() => { if (active) setLoading(false); });
    }, 250);
    return () => { active = false; controller.abort(); window.clearTimeout(timer); };
  }, [props.value, props.readOnly, props.disabled, state]);
  return <Autocomplete {...props} label={label} loading={loading} maxLength={120} autoComplete="address-level2" placeholder="Digite o nome da cidade"
    hint={failed ? "Sugestões indisponíveis. Você pode digitar a cidade e a UF." : props.hint}
    options={cities.map((city) => ({ value: `${city.name}:${city.state}`, label: city.name, description: city.state }))}
    onSelect={(option) => { const city = cities.find((item) => `${item.name}:${item.state}` === option.value); if (city) onSelect(city); }} />;
}
