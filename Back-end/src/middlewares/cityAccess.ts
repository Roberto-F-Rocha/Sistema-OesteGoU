import { prisma } from "../lib/prisma";

export async function cityAccess(req, res, next) {
  const user = req.user;

  if (!user || !user.cityId) {
    return res.status(403).json({ error: "Usuário sem cidade definida" });
  }

  // Sharing transport never transfers municipal administrative permissions.
  req.allowedCities = [user.cityId];

  return next();
}
