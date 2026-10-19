import municipalities from "../data/municipalities.json";
import { prisma } from "../lib/prisma";

// Public reference data from IBGE /api/v1/localidades/municipios, retrieved 2026-10-18.
// Keep it separate from the municipalities that actually participate in transport.
const normalize = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
export async function searchCities(req, res) {
  if (typeof req.query.q !== "undefined" && typeof req.query.q !== "string" || typeof req.query.state !== "undefined" && typeof req.query.state !== "string") return res.status(400).json({ error: "Informe cidade e UF válidas." });
  const query = normalize(String(req.query.q ?? "").slice(0, 120));
  const state = String(req.query.state ?? "").toUpperCase();
  if (state && !/^[A-Z]{2}$/.test(state)) return res.status(400).json({ error: "Informe uma UF válida." });
  const local = await prisma.city.findMany({ select: { name: true, state: true } });
  const unique = new Map([...municipalities, ...local].map((city) => [`${normalize(city.name)}:${city.state}`, city]));
  const cities = [...unique.values()].filter((city) => (!state || city.state === state) && normalize(city.name).includes(query))
    .sort((a, b) => Number(normalize(b.name).startsWith(query)) - Number(normalize(a.name).startsWith(query)) || a.name.localeCompare(b.name, "pt-BR") || a.state.localeCompare(b.state))
    .slice(0, 30);
  res.set("Cache-Control", "public, max-age=3600");
  return res.json(cities);
}
