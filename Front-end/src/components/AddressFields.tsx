import { useEffect, useRef, useState } from "react";
import { MapPin } from "lucide-react";
import Autocomplete from "./Autocomplete";
import CityAutocomplete from "./CityAutocomplete";
import { Input } from "./ui/input";
import { Label } from "./ui/label";
import { addressSearchPath, BRAZIL_STATES, formatCep, normalizeLocation, postalLookup, type AddressData, type PostalAddress } from "@/lib/locations";

interface Props {
  value: AddressData; onChange: (value: AddressData) => void; idPrefix?: string;
  required?: boolean; disabled?: boolean; lockCity?: boolean; title?: string;
}
export default function AddressFields({ value, onChange, idPrefix = "", required = false, disabled = false, lockCity = false, title = "Endereço" }: Props) {
  const latest = useRef({ value, onChange }); latest.current = { value, onChange };
  const resolvedCep = useRef(value.cep.replace(/\D/g, ""));
  const generalCep = useRef("");
  const [status, setStatus] = useState("");
  const [cepError, setCepError] = useState("");
  const [cepLoading, setCepLoading] = useState(false);
  const [streetLoading, setStreetLoading] = useState(false);
  const [addresses, setAddresses] = useState<PostalAddress[]>([]);
  const [known, setKnown] = useState<PostalAddress[]>([]);
  const cepInput = useRef<HTMLInputElement>(null);
  const id = (name: string) => `${idPrefix}${name}`;
  const cityKey = `${value.state}:${normalizeLocation(value.city)}`;
  function update(patch: Partial<AddressData>) { latest.current.onChange({ ...latest.current.value, ...patch }); }
  function matchesCity(address: PostalAddress) { const current = latest.current.value; return normalizeLocation(address.localidade) === normalizeLocation(current.city) && address.uf === current.state; }
  function applyAddress(address: PostalAddress) {
    if (lockCity && !matchesCity(address)) { setCepError("O CEP pertence a outro município. Para mudar seu município, solicite uma transferência à administração."); return; }
    setCepError("");
    resolvedCep.current = address.cep.replace(/\D/g, "");
    generalCep.current = !address.logradouro && !address.bairro ? resolvedCep.current : "";
    const sameCity = matchesCity(address);
    update({ cep: formatCep(address.cep), city: address.localidade, state: address.uf,
      street: address.logradouro || (sameCity ? latest.current.value.street : ""),
      neighborhood: address.bairro || (sameCity ? latest.current.value.neighborhood : ""),
    });
    if (address.logradouro || address.bairro) setKnown((previous) => [...previous.filter((item) => item.cep !== address.cep), address]);
    setStatus(address.logradouro ? "Endereço encontrado. Confira os dados e informe o número." : "CEP geral do município encontrado. Complete a rua, o bairro e o número.");
  }
  useEffect(() => { cepInput.current?.setCustomValidity(cepError); }, [cepError]);
  useEffect(() => { setAddresses([]); setKnown([]); generalCep.current = ""; }, [cityKey]);

  useEffect(() => {
    const digits = value.cep.replace(/\D/g, "");
    if (digits.length !== 8 || digits === resolvedCep.current) { setCepLoading(false); return; }
    const controller = new AbortController(); let active = true;
    const timer = window.setTimeout(async () => {
      setCepLoading(true); setCepError(""); setStatus("Consultando CEP…");
      try {
        const address = await postalLookup<PostalAddress>(digits, controller.signal);
        if (!active) return;
        if (address.erro || !address.cep) { setCepError("CEP não encontrado. Confira os oito dígitos informados."); setStatus(""); return; }
        applyAddress(address);
      } catch { if (active) setStatus("Consulta de CEP indisponível. Você pode preencher o endereço manualmente."); }
      finally { if (active) setCepLoading(false); }
    }, 400);
    return () => { active = false; controller.abort(); window.clearTimeout(timer); };
    // Requests are tied to the CEP and locked municipality. The ref keeps editable values current.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value.cep, lockCity, lockCity ? cityKey : ""]);

  useEffect(() => {
    if (value.city.trim().length < 3 || !BRAZIL_STATES.includes(value.state)) return;
    const controller = new AbortController(); let active = true;
    const timer = window.setTimeout(async () => {
      try {
        const results = await postalLookup<PostalAddress[]>(addressSearchPath(value.state, value.city, value.city), controller.signal);
        if (!active || !Array.isArray(results)) return;
        const general = results.filter((item) => matchesCity(item) && !item.logradouro && !item.bairro);
        const codes = new Set(general.map((item) => item.cep));
        if (codes.size === 1 && !latest.current.value.cep) applyAddress(general[0]);
        else if (!latest.current.value.cep) setStatus("Selecione a rua para encontrar o CEP. Cidades com vários CEPs precisam do endereço completo.");
        const sample = await postalLookup<PostalAddress[]>(addressSearchPath(value.state, value.city, "Rua"), controller.signal);
        if (active && Array.isArray(sample)) setKnown((previous) => [...previous, ...sample.filter(matchesCity)]);
      } catch { if (active) setStatus("Sugestões de endereço indisponíveis. O preenchimento manual continua disponível."); }
    }, 500);
    return () => { active = false; controller.abort(); window.clearTimeout(timer); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cityKey]);

  useEffect(() => {
    if (value.street.trim().length < 3 || value.city.trim().length < 3 || !BRAZIL_STATES.includes(value.state)) { setAddresses([]); setStreetLoading(false); return; }
    const controller = new AbortController(); let active = true;
    const timer = window.setTimeout(async () => {
      setStreetLoading(true);
      try {
        const result = await postalLookup<PostalAddress[]>(addressSearchPath(value.state, value.city, value.street), controller.signal);
        if (active && Array.isArray(result)) {
          const matches = result.filter(matchesCity);
          setAddresses(matches);
          setKnown((previous) => [...new Map([...previous, ...matches].map((item) => [item.cep, item])).values()]);
        }
      } catch { if (active) { setAddresses([]); setStatus("Busca de ruas indisponível. Você pode digitar o endereço completo."); } }
      finally { if (active) setStreetLoading(false); }
    }, 450);
    return () => { active = false; controller.abort(); window.clearTimeout(timer); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cityKey, value.street]);

  const neighborhoods = [...new Set(known.map((item) => item.bairro).filter(Boolean))].filter((name) => normalizeLocation(name).includes(normalizeLocation(value.neighborhood))).sort((a, b) => a.localeCompare(b, "pt-BR"));
  return <fieldset disabled={disabled} className="min-w-0 space-y-5 rounded-xl border bg-muted/20 p-4 sm:p-5">
    <legend className="flex items-center gap-2 px-2 font-semibold"><MapPin aria-hidden="true" className="h-4 w-4 text-primary" />{title}</legend>
    <p className="text-sm text-muted-foreground">Busque pela cidade e rua ou informe o CEP para preencher os demais campos.</p>
    <div className="grid min-w-0 gap-4 sm:grid-cols-[minmax(0,1fr)_7rem]">
      <CityAutocomplete id={id("city")} name="city" value={value.city} state={value.state || undefined} required={required} disabled={disabled} readOnly={lockCity}
        hint={lockCity ? "O município do cadastro só muda após aprovação de uma transferência." : "Digite e selecione uma sugestão. A UF será preenchida junto."}
        onChange={(city) => { const confirmed = !!resolvedCep.current; resolvedCep.current = ""; setCepError(""); update({ city, ...(confirmed ? { cep: "", street: "", neighborhood: "" } : {}) }); }}
        onSelect={(city) => { if (city.name !== value.city || city.state !== value.state) { resolvedCep.current = ""; setCepError(""); update({ city: city.name, state: city.state, cep: "", street: "", neighborhood: "" }); } else update({ city: city.name, state: city.state }); }} />
      <div className="space-y-2"><Label htmlFor={id("state")}>UF{required && <span aria-hidden="true" className="ml-1 text-destructive">*</span>}</Label>
        <select id={id("state")} name="state" value={value.state} required={required} disabled={disabled || lockCity} autoComplete="address-level1" className="form-select"
          onChange={(event) => { resolvedCep.current = ""; setCepError(""); update({ state: event.target.value, ...(value.state && value.state !== event.target.value ? { city: "", cep: "", street: "", neighborhood: "" } : {}) }); }}>
          <option value="">UF</option>{BRAZIL_STATES.map((state) => <option key={state}>{state}</option>)}
        </select>
      </div>
    </div>
    <div className="grid gap-4 sm:grid-cols-[12rem_minmax(0,1fr)]">
      <div className="space-y-2"><Label htmlFor={id("cep")}>CEP{required && <span aria-hidden="true" className="ml-1 text-destructive">*</span>}</Label>
        <Input ref={cepInput} id={id("cep")} name="cep" value={value.cep} inputMode="numeric" autoComplete="postal-code" placeholder="00000-000" maxLength={9} pattern="[0-9]{5}-?[0-9]{3}" required={required} aria-busy={cepLoading} aria-invalid={!!cepError} aria-describedby={`${id("cep")}-status`}
          onChange={(event) => { resolvedCep.current = ""; setCepError(""); update({ cep: formatCep(event.target.value) }); }} />
      </div>
      <Autocomplete id={id("street")} name="street" label="Rua" value={value.street} required={required} disabled={disabled} maxLength={180} autoComplete="address-line1" loading={streetLoading} placeholder="Digite pelo menos 3 letras"
        options={addresses.filter((item) => item.logradouro && (!value.neighborhood || normalizeLocation(item.bairro).includes(normalizeLocation(value.neighborhood)))).map((item) => ({ value: `${item.cep}:${item.logradouro}:${item.complemento ?? ""}`, label: item.logradouro, description: [item.bairro, item.cep, item.complemento].filter(Boolean).join(" · ") }))}
        onChange={(street) => { const cep = value.cep.replace(/\D/g, ""); update({ street, ...(cep && cep === resolvedCep.current && cep !== generalCep.current ? { cep: "" } : {}) }); }}
        onSelect={(option) => { const address = addresses.find((item) => `${item.cep}:${item.logradouro}:${item.complemento ?? ""}` === option.value); if (address) applyAddress(address); }} />
    </div>
    <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_9rem]">
      <Autocomplete id={id("neighborhood")} name="neighborhood" label="Bairro" value={value.neighborhood} required={required} disabled={disabled} maxLength={120} autoComplete="address-level3" placeholder="Digite ou escolha o bairro"
        hint="As sugestões dependem dos endereços encontrados. Se necessário, informe o bairro manualmente."
        options={neighborhoods.map((name) => ({ value: name, label: name }))} onChange={(neighborhood) => update({ neighborhood })} onSelect={(option) => update({ neighborhood: option.value })} />
      <div className="space-y-2"><Label htmlFor={id("number")}>Número{required && <span aria-hidden="true" className="ml-1 text-destructive">*</span>}</Label><Input id={id("number")} name="number" value={value.number} required={required} maxLength={20} autoComplete="address-line2" placeholder="Ex.: 120 ou S/N" onChange={(event) => update({ number: event.target.value })} /></div>
    </div>
    <p id={`${id("cep")}-status`} role={cepError ? "alert" : "status"} className={`text-sm ${cepError ? "text-destructive" : "text-muted-foreground"}`}>{cepError || status}</p>
  </fieldset>;
}
