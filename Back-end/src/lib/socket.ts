import { Server } from "socket.io";
import jwt from "jsonwebtoken";
import { prisma } from "./prisma";
import { localDate } from "../utils/tripDate";

let io: Server | null = null;

function getAllowedOrigins() {
  const origins = new Set<string>();

  if (process.env.FRONTEND_URL) origins.add(process.env.FRONTEND_URL);
  if (process.env.FRONTEND_URLS) {
    process.env.FRONTEND_URLS.split(",").map((origin) => origin.trim()).filter(Boolean).forEach((origin) => origins.add(origin));
  }

  origins.add("https://oestegou.up.railway.app");
  origins.add("https://incredible-harmony-production-4273.up.railway.app");
  origins.add("http://localhost:8080");
  origins.add("http://localhost:5173");

  return Array.from(origins);
}

export function initSocket(server: any) {
  io = new Server(server, {
    cors: {
      origin: getAllowedOrigins(),
      methods: ["GET", "POST", "PATCH", "DELETE"],
      credentials: true,
    },
  });

  io.use(async (socket, next) => {
    const token = socket.handshake.auth?.token || socket.handshake.headers.authorization?.replace("Bearer ", "");

    if (!token) return next(new Error("Autenticação obrigatória"));

    try {
      const secret = process.env.JWT_ACCESS_SECRET;
      if (!secret) throw new Error("JWT_ACCESS_SECRET não definido");
      const decoded = jwt.verify(token, secret) as jwt.JwtPayload;
      const user = await prisma.user.findUnique({ where: { id: decoded.id }, select: { id: true, role: true, cityId: true, status: true, mustChangePassword: true, authVersion: true } });
      if (!user || user.status !== "active" || user.mustChangePassword || user.authVersion !== (decoded.version ?? 0)) return next(new Error("Sessão não autorizada"));
      socket.data.user = user;
      return next();
    } catch (error) {
      return next(new Error("Token inválido"));
    }
  });

  io.on("connection", (socket) => {
    const user = socket.data.user as any;

    if (user?.id) socket.join(`user_${user.id}`);
    if (user?.role) socket.join(`role_${user.role}`);
    if (user?.cityId) socket.join(`city_${user.cityId}`);
    if (user?.cityId && user.role === "admin") socket.join(`city_${user.cityId}_admins`);

    socket.on("join_user", (userId) => { if (Number(userId) === user.id) socket.join(`user_${user.id}`); });
    socket.on("join_city", (cityId) => { if (Number(cityId) === user.cityId) socket.join(`city_${user.cityId}`); });
    socket.on("join_route", async (routeId) => {
      const id = Number(routeId);
      if (!Number.isInteger(id) || id <= 0) return;
      try {
        const route = await prisma.transportRoute.findUnique({ where: { id }, select: { cityId: true, driverId: true, runs: { where: { driverId: user.id, serviceDate: { gte: localDate() } }, select: { id: true }, take: 1 }, reservations: { where: { userId: user.id, status: { in: ["pending", "confirmed"] } }, select: { id: true }, take: 1 }, trips: { where: { userId: user.id, status: "confirmed", serviceDate: { gte: localDate() } }, select: { id: true }, take: 1 } } });
        if (!route) return;
        if (user.role === "admin" && route.cityId === user.cityId || user.role === "driver" && (route.driverId === user.id || route.runs.length) || user.role === "student" && (route.reservations.length || route.trips.length)) socket.join(`route_${id}`);
      } catch { /* A temporary query failure must not terminate the socket server. */ }
    });
  });

  return io;
}

export function getIO() { return io; }
export function emitToUser(userId: number, event: string, payload: unknown) { io?.to(`user_${userId}`).emit(event, payload); }
export function emitToCity(cityId: number, event: string, payload: unknown) { io?.to(`city_${cityId}`).emit(event, payload); }
export function emitToCityAdmins(cityId: number, event: string, payload: unknown) { io?.to(`city_${cityId}_admins`).emit(event, payload); }
export function emitToRoute(routeId: number, event: string, payload: unknown) { io?.to(`route_${routeId}`).emit(event, payload); }
export function emitToAdmins(event: string, payload: unknown) { io?.to("role_admin").emit(event, payload); }
