import { prisma } from "../lib/prisma";

// Only public catalog fields; never exposes accounts or municipal administration data.
export async function registrationOptions(_req, res) {
  const [cities, universities] = await Promise.all([
    prisma.city.findMany({ select: { id: true, name: true, state: true }, orderBy: [{ state: "asc" }, { name: "asc" }] }),
    prisma.university.findMany({ select: { name: true }, orderBy: { name: "asc" } }),
  ]);
  return res.json({ cities, institutions: [...new Set(universities.map((item) => item.name))] });
}
