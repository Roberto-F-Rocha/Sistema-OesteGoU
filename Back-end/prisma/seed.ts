import { PrismaClient, Prisma, UserRole } from "@prisma/client";
import bcrypt from "bcryptjs";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import PDFDocument from "pdfkit";
import dotenv from "dotenv";

const backendDir = path.resolve(__dirname, "..");
dotenv.config({ path: path.join(backendDir, ".env"), quiet: true });
const credentialsPath = path.join(backendDir, ".seed-demo.local.json");
const databasePath = path.join(backendDir, "prisma/dev.db");

function assertLocalDatabase() {
  // Never target PostgreSQL, production or another SQLite file with demo data.
  if (process.env.NODE_ENV === "production" || process.env.DATABASE_URL !== "file:./dev.db") {
    throw new Error("O seed demo exige ambiente local e DATABASE_URL=file:./dev.db.");
  }
  if (!fs.existsSync(databasePath) || fs.lstatSync(databasePath).isSymbolicLink()) {
    throw new Error("Inicialize o SQLite local antes de executar o seed demo.");
  }
}

const accounts: { nome: string; email: string; role: UserRole; cpf: string; phone: string }[] = [
  { nome: "Admin Demo", email: "admindemo@demo.com", role: "admin", cpf: "10000000001", phone: "84999990001" },
  { nome: "Admin Limpo", email: "adminlimpo@demo.com", role: "admin", cpf: "10000000002", phone: "84999990002" },
  { nome: "Motorista Demo", email: "motoristademo@demo.com", role: "driver", cpf: "20000000001", phone: "84988880001" },
  { nome: "Motorista Limpo", email: "motoristalimpo@demo.com", role: "driver", cpf: "20000000002", phone: "84988880002" },
  { nome: "Aluno Demo", email: "alunodemo@demo.com", role: "student", cpf: "30000000001", phone: "84977770001" },
  { nome: "Aluno Limpo", email: "alunolimpo@demo.com", role: "student", cpf: "30000000002", phone: "84977770002" },
];

function examplePdf(): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const document = new PDFDocument({ size: "A4", margin: 50 });
    const chunks: Buffer[] = [];
    document.on("data", (chunk) => chunks.push(chunk));
    document.on("end", () => resolve(Buffer.concat(chunks)));
    document.on("error", reject);
    document.fontSize(20).text("OesteGoU - Documento de teste");
    document.moveDown().fontSize(12).text("Exemplo ficticio para testar a visualizacao e a analise de documentos no ambiente local.");
    document.moveDown().text("Este arquivo nao e um comprovante de matricula nem uma habilitacao real.");
    document.end();
  });
}

async function main() {
  assertLocalDatabase();
  const prisma = new PrismaClient({ datasources: { db: { url: `file:${databasePath.replaceAll("\\", "/")}` } } });
  try {
    const saved: { accounts: { email: string; password: string }[] } = fs.existsSync(credentialsPath)
      ? JSON.parse(fs.readFileSync(credentialsPath, "utf8")) : { accounts: [] };
    if (!Array.isArray(saved.accounts) || saved.accounts.some((account) => typeof account.email !== "string" || typeof account.password !== "string")) {
      throw new Error("Arquivo privado de credenciais invalido; nenhum dado foi alterado.");
    }
    const existing = await prisma.user.findMany({ where: { email: { in: accounts.map((account) => account.email) } }, select: { email: true } });
    const hashes = new Map<string, string>();
    for (const account of accounts) {
      if (existing.some((user) => user.email === account.email)) continue;
      let credential = saved.accounts.find((item) => item.email === account.email);
      if (!credential) {
        credential = { email: account.email, password: crypto.randomBytes(18).toString("base64url") };
        saved.accounts.push(credential);
      }
      hashes.set(account.email, await bcrypt.hash(credential.password, 12));
    }
    // Save before insertion: a filesystem failure must not create inaccessible users.
    // On repeat executions passwords, sessions and user changes are preserved.
    if (hashes.size) fs.writeFileSync(credentialsPath, JSON.stringify(saved, null, 2), { mode: 0o600 });
    const pdf = await examplePdf();
    const result = await prisma.$transaction(async (tx) => {
      const city = await tx.city.upsert({ where: { name_state: { name: "Riacho da Cruz", state: "RN" } }, update: {}, create: { name: "Riacho da Cruz", state: "RN" } });
      const university = await tx.university.findFirst({ where: { name: "UFERSA - Campus Pau dos Ferros" }, orderBy: { id: "asc" } })
        ?? await tx.university.create({ data: { name: "UFERSA - Campus Pau dos Ferros", cityName: "Pau dos Ferros", cityId: city.id } });
      const users = new Map<string, Awaited<ReturnType<typeof tx.user.create>>>();
      for (const account of accounts) {
        const previous = await tx.user.findUnique({ where: { email: account.email } });
        if (previous && (previous.role !== account.role || previous.cityId !== city.id || previous.cpf !== account.cpf)) {
          throw new Error("Um identificador demo ja pertence a outro cadastro; insercao cancelada.");
        }
        const user = previous ?? await tx.user.create({ data: {
          ...account, cityId: city.id, senha: hashes.get(account.email)!, status: "active",
          institution: account.role === "student" ? "UFERSA" : null,
        } });
        users.set(account.email, user);
      }
      const admin = users.get("admindemo@demo.com")!;
      const driver = users.get("motoristademo@demo.com")!;
      const student = users.get("alunodemo@demo.com")!;
      const cleanStudent = users.get("alunolimpo@demo.com")!;
      const points: Prisma.PickupPointUncheckedCreateInput[] = [
        { name: "Praça Central", address: "Centro de Riacho da Cruz", type: "ida", active: true, latitude: -5.926, longitude: -37.947, cityId: city.id },
        { name: "Terminal Rodoviário", address: "Rodoviária Municipal", type: "ida", active: true, latitude: -5.928, longitude: -37.949, cityId: city.id },
        { name: "UFERSA - Portão Principal", address: "Campus Pau dos Ferros", type: "volta", active: true, universityId: university.id, cityId: city.id },
        { name: "UFERSA - Biblioteca", address: "Campus Pau dos Ferros", type: "volta", active: true, universityId: university.id, cityId: city.id },
      ];
      const savedPoints = [];
      for (const point of points) savedPoints.push(await tx.pickupPoint.findFirst({ where: { name: point.name, cityId: city.id, type: point.type, universityId: point.universityId ?? null } }) ?? await tx.pickupPoint.create({ data: point }));
      const vehicles = [];
      for (const data of [
        { plate: "DEM0A01", name: "Ônibus Demo", model: "Mercedes-Benz OF-1721", capacity: 44 },
        { plate: "LMP0A02", name: "Ônibus Limpo", model: "Volare W9", capacity: 28 },
      ]) {
        const vehicle = await tx.vehicle.findUnique({ where: { plate: data.plate } });
        if (vehicle && vehicle.cityId !== city.id) throw new Error("Placa demo em uso por outro municipio; insercao cancelada.");
        vehicles.push(vehicle ?? await tx.vehicle.create({ data: { ...data, cityId: city.id, active: true } }));
      }
      const definitions = [
        { name: "Riacho da Cruz → UFERSA | Manhã", time: "06:00", type: "ida" as const, day: "Segunda", point: 0 },
        { name: "UFERSA → Riacho da Cruz | Manhã", time: "11:40", type: "volta" as const, day: "Segunda", point: 2 },
        { name: "Riacho da Cruz → UFERSA | Noite", time: "18:00", type: "ida" as const, day: "Terça", point: 1 },
        { name: "UFERSA → Riacho da Cruz | Noite", time: "22:10", type: "volta" as const, day: "Terça", point: 3 },
      ];
      for (const definition of definitions) {
        let route = await tx.transportRoute.findFirst({ where: { cityId: city.id, name: definition.name } });
        if (!route) {
          const schedule = await tx.schedule.create({ data: { time: definition.time, type: definition.type, active: true, universityId: university.id } });
          route = await tx.transportRoute.create({ data: { name: definition.name, cityId: city.id, scheduleId: schedule.id, vehicleId: vehicles[0].id, driverId: driver.id, active: true } });
        }
        for (const [order, point] of savedPoints.filter((point) => point.type === definition.type).entries()) {
          await tx.routePoint.upsert({ where: { routeId_pickupPointId: { routeId: route.id, pickupPointId: point.id } }, update: {}, create: { routeId: route.id, pickupPointId: point.id, order: order + 1 } });
        }
        if (!await tx.reservation.findFirst({ where: { userId: student.id, routeId: route.id, dayOfWeek: definition.day } })) {
          await tx.reservation.create({ data: {
            userId: student.id, scheduleId: route.scheduleId, routeId: route.id,
            pickupPointId: savedPoints[definition.point].id, dayOfWeek: definition.day,
            weeklyGroupId: `seed-demo:${student.id}:${definition.day}`, status: "confirmed",
          } });
        }
      }
      for (const data of [
        { userId: student.id, type: "enrollment_proof" as const, status: "pending" as const, fileName: "matricula-aluno-demo.pdf", moderationStatus: "pending" as const },
        { userId: driver.id, type: "driver_license" as const, status: "approved" as const, fileName: "cnh-motorista-demo.pdf", moderationStatus: "approved" as const },
      ]) {
        if (!await tx.userDocument.findFirst({ where: { userId: data.userId, fileName: data.fileName, type: data.type } })) {
          await tx.userDocument.create({ data: { ...data, fileData: Uint8Array.from(pdf), mimeType: "application/pdf", sizeBytes: pdf.length,
            ...(data.status === "approved" ? { reviewedById: admin.id, reviewedAt: new Date() } : {}),
          } });
        }
      }
      for (const data of [
        { userId: student.id, title: "Grade semanal de teste", message: "Sua grade fixa inclui segunda de manhã e terça à noite. A presença é automática; avise suas ausências por data.", type: "info" as const, link: "/aluno" },
        { userId: driver.id, title: "Rota atribuída", message: "Você foi vinculado às rotas demo da UFERSA.", type: "info" as const, link: "/motorista" },
        { userId: admin.id, title: "Ambiente demo preparado", message: "Usuários, rotas, horários, veículos e grade semanal de teste disponíveis.", type: "success" as const, link: "/admin" },
        { userId: cleanStudent.id, title: "Bem-vindo ao OesteGoU", message: "Seu usuário limpo está pronto para testar o cadastro de horários do zero.", type: "info" as const, link: "/aluno/horarios" },
      ]) {
        const previous = await tx.notification.findMany({ where: { userId: data.userId, title: data.title } });
        if (!previous.some((notice) => (notice.metadata as { source?: string })?.source === "seed_demo_sqlite")) {
          await tx.notification.create({ data: { ...data, metadata: { source: "seed_demo_sqlite", senderRole: "system" } } });
        }
      }
      if (!await tx.auditLog.findFirst({ where: { entity: "DemoSeed", entityId: "sqlite-v1" } })) {
        await tx.auditLog.create({ data: { userId: admin.id, cityId: city.id, action: "create", entity: "DemoSeed", entityId: "sqlite-v1", description: "Exemplos fictícios inseridos no SQLite local sem exclusão de dados." } });
      }
      if ((await tx.$queryRawUnsafe<unknown[]>("PRAGMA foreign_key_check")).length) throw new Error("Falha na integridade dos relacionamentos; insercao cancelada.");
      return { users: users.size, vehicles: vehicles.length, routes: definitions.length, weeklyTrips: definitions.length };
    }, { timeout: 30_000 });
    console.log("Seed demo SQLite concluido, sem excluir registros nem redefinir senhas existentes.");
    console.log(JSON.stringify(result));
    console.log("Credenciais geradas em Back-end/.seed-demo.local.json (arquivo privado, ignorado pelo Git).");
  } finally { await prisma.$disconnect(); }
}

main().catch((error) => {
  // Prisma exceptions may include input data. Never print the raw exception.
  console.error("Seed demo nao concluido. Confira o SQLite local, conflitos nos identificadores e o arquivo privado de credenciais.");
  if (error instanceof Error && error.constructor === Error) console.error(error.message);
  process.exitCode = 1;
});
