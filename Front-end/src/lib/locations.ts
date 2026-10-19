export interface CityOption { name: string; state: string; }
export interface AddressData { city: string; state: string; cep: string; street: string; number: string; neighborhood: string; }
export interface PostalAddress { cep: string; logradouro: string; bairro: string; localidade: string; uf: string; complemento?: string; erro?: boolean | string; }
export const normalizeLocation = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
export const formatCep = (value: string) => value.replace(/\D/g, "").slice(0, 8).replace(/^(\d{5})(\d)/, "$1-$2");
export const BRAZIL_STATES = ["AC", "AL", "AP", "AM", "BA", "CE", "DF", "ES", "GO", "MA", "MT", "MS", "MG", "PA", "PB", "PR", "PE", "PI", "RJ", "RN", "RS", "RO", "RR", "SC", "SP", "SE", "TO"];
const cache = new Map<string, { expires: number; data: unknown }>();
export async function postalLookup<T>(suffix: string, signal: AbortSignal): Promise<T> {
  const saved = cache.get(suffix);
  if (saved && saved.expires > Date.now()) return saved.data as T;
  const timeout = new AbortController();
  const abort = () => timeout.abort();
  signal.addEventListener("abort", abort, { once: true });
  if (signal.aborted) timeout.abort();
  const timer = window.setTimeout(abort, 8000);
  try {
    const response = await fetch(`https://viacep.com.br/ws/${suffix}/json/`, { signal: timeout.signal });
    if (!response.ok) throw new Error("Consulta de endereço indisponível.");
    const data = await response.json();
    if (cache.size >= 100) cache.delete(cache.keys().next().value!);
    cache.set(suffix, { expires: Date.now() + 10 * 60_000, data });
    return data;
  } finally { window.clearTimeout(timer); signal.removeEventListener("abort", abort); }
}
export const addressSearchPath = (state: string, city: string, street: string) => [state, city, street].map(encodeURIComponent).join("/");
