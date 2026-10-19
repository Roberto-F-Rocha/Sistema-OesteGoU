const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const net = require("node:net");
const crypto = require("node:crypto");
const { spawn } = require("node:child_process");
const { DatabaseSync } = require("node:sqlite");
const { PrismaClient } = require("@prisma/client");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const { sameName } = require("../dist/utils/textComparison");
require("dotenv").config({ path: path.resolve(__dirname, "../.env"), quiet: true });

async function main() {
  require("./checkApiContracts.cjs")();
  const root = path.resolve(__dirname, "..");
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), "oestegou-check-"));
  const databasePath = path.join(temp, "check.db");
  const databaseUrl = `file:${databasePath.replaceAll("\\", "/")}`;
  const sqlite = new DatabaseSync(databasePath);
  const migrations = path.join(root, "prisma/migrations-sqlite");
  for (const directory of fs.readdirSync(migrations, { withFileTypes: true }).filter((entry) => entry.isDirectory()).sort((a, b) => a.name.localeCompare(b.name))) {
    sqlite.exec(fs.readFileSync(path.join(migrations, directory.name, "migration.sql"), "utf8"));
  }
  sqlite.close();
  const prisma = new PrismaClient({ datasources: { db: { url: databaseUrl } } });
  let server;
  const mail = await require("./localMailTest.cjs")();
  try {
    assert(sameName("PRAÇA SÃO JOSÉ", "praça são josé"));
    assert(!sameName("São", "Sao"));
    const password = crypto.randomBytes(32).toString("base64url");
    const hash = await bcrypt.hash(password, 10);
    const city = await prisma.city.create({ data: { name: "Cidade de teste", state: "RN" } });
    const admin = await prisma.user.create({ data: { nome: "Admin teste", email: "admin@test.invalid", senha: hash, role: "admin", cityId: city.id } });
    const student = await prisma.user.create({ data: { nome: "Aluno teste", email: "student@test.invalid", senha: hash, role: "student", cityId: city.id } });
    const driver = await prisma.user.create({ data: { nome: "Motorista teste", email: "driver@test.invalid", senha: hash, role: "driver", cityId: city.id } });
    const university = await prisma.university.create({ data: { name: "UNIVERSIDADE SÃO JOSÉ", cityId: city.id } });
    const point = await prisma.pickupPoint.create({ data: { name: "PRAÇA SÃO JOSÉ", cityId: city.id } });
    const vehicle = await prisma.vehicle.create({ data: { plate: "TEST001", capacity: 20, cityId: city.id } });
    const schedule = await prisma.schedule.create({ data: { time: "08:00", type: "ida", universityId: university.id } });
    const route = await prisma.transportRoute.create({ data: { name: "Rota teste", cityId: city.id, scheduleId: schedule.id, vehicleId: vehicle.id, driverId: driver.id, points: { create: { pickupPointId: point.id, order: 1 } } } });
    const reservation = await prisma.reservation.create({ data: { userId: student.id, scheduleId: schedule.id, routeId: route.id, pickupPointId: point.id, dayOfWeek: "Segunda" } });
    assert.equal((await prisma.reservation.findUnique({ where: { id: reservation.id }, include: { route: { include: { city: true } } } })).route.city.id, city.id);
    await prisma.reservation.update({ where: { id: reservation.id }, data: { status: "confirmed" } });
    assert.equal((await prisma.reservation.findUnique({ where: { id: reservation.id } })).status, "confirmed");
    await prisma.reservation.delete({ where: { id: reservation.id } });
    assert.equal(await prisma.reservation.count(), 0);
    const document = await prisma.userDocument.create({ data: { userId: student.id, type: "general", fileName: "teste.txt", fileData: new Uint8Array([1, 2, 3]), mimeType: "text/plain", sizeBytes: 3 } });
    assert.deepEqual(Array.from((await prisma.userDocument.findUnique({ where: { id: document.id } })).fileData), [1, 2, 3]);
    const notice = await prisma.notification.create({ data: { userId: student.id, title: "SUPERLOTAÇÃO", message: "CAPACIDADE", metadata: { nested: { ok: true }, values: [1, "a"] } } });
    assert.deepEqual((await prisma.notification.findUnique({ where: { id: notice.id } })).metadata, { nested: { ok: true }, values: [1, "a"] });
    await assert.rejects(prisma.reservation.create({ data: { userId: -1, scheduleId: schedule.id } }), (error) => error.code === "P2003");
    assert.deepEqual(await prisma.$queryRawUnsafe("PRAGMA foreign_key_check"), []);
    assert.equal((await prisma.$queryRawUnsafe("PRAGMA integrity_check"))[0].integrity_check, "ok");

    const probe = net.createServer();
    await new Promise((resolve, reject) => probe.once("error", reject).listen(0, "127.0.0.1", resolve));
    const port = probe.address().port;
    await new Promise((resolve) => probe.close(resolve));
    const frontendProbe = net.createServer(); await new Promise((resolve) => frontendProbe.listen(0, "127.0.0.1", resolve)); const frontendPort = frontendProbe.address().port; await new Promise((resolve) => frontendProbe.close(resolve));
    server = spawn(process.execPath, ["-e", 'require("./dist/server.js")'], { cwd: root, env: { ...process.env, DATABASE_URL: databaseUrl, PORT: String(port), FRONTEND_URLS: `http://localhost:${frontendPort},http://127.0.0.1:${frontendPort}`, SMTP_HOST: "127.0.0.1", SMTP_PORT: String(mail.port), SMTP_FROM: "test@localhost.invalid", SMTP_USER: "", SMTP_PASSWORD: "", SMTP_SECURE: "false" }, stdio: ["ignore", "pipe", "pipe"], windowsHide: true });
    let serverOutput = "";
    const capture = (chunk) => { serverOutput = (serverOutput + chunk.toString()).slice(-6000); }; server.stdout.on("data", capture); server.stderr.on("data", capture);
    const url = `http://127.0.0.1:${port}`;
    let ready = false;
    const startupDeadline = Date.now() + 90000;
    while (Date.now() < startupDeadline) {
      if (server.exitCode !== null) throw new Error("Servidor de teste encerrou antes de responder.");
      try { ready = (await fetch(`${url}/health`, { signal: AbortSignal.timeout(1500) })).ok; } catch {}
      if (ready) break;
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    if (!ready) {
      for (const [name, value] of Object.entries(process.env)) if (/SECRET|PRIVATE|PASSWORD|TOKEN|DATABASE_URL/.test(name) && value) serverOutput = serverOutput.replaceAll(value, "[redacted]");
      throw new Error(`Servidor de teste indisponivel. Diagnostico: ${serverOutput}`);
    }
    async function request(endpoint, { token, body, form, method = "GET" } = {}) {
      return fetch(url + endpoint, { method, headers: { Origin: "http://localhost:8080", ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(body ? { "Content-Type": "application/json" } : {}) }, ...(form ? { body: form } : body ? { body: JSON.stringify(body) } : {}) });
    }
    assert.equal((await request("/auth/me")).status, 401);
    const health = await request("/health");
    assert.equal(health.headers.get("access-control-allow-origin"), "http://localhost:8080");
    const preflight = await request("/auth/login", { method: "OPTIONS" });
    assert.equal(preflight.status, 204);
    assert.equal((await request("/auth/login", { method: "POST", body: { email: admin.email, senha: "invalid" } })).status, 401);
    const sessions = {};
    for (const user of [admin, student, driver]) {
      const response = await request("/auth/login", { method: "POST", body: { email: user.email, senha: password } });
      assert.equal(response.status, 200);
      sessions[user.role] = await response.json();
      const claims = jwt.verify(sessions[user.role].accessToken, process.env.JWT_ACCESS_SECRET);
      assert.equal(claims.id, user.id);
      const me = await request("/auth/me", { token: sessions[user.role].accessToken });
      assert.equal(me.status, 200);
      assert.equal((await me.json()).role, user.role);
    }
    const token = sessions.admin.accessToken;
    for (const endpoint of ["/admin/dashboard", "/admin/analytics/dashboard", "/admin/users", "/admin/vehicles", "/admin/universities", "/admin/schedules", "/admin/pickup-points", "/admin/documents", "/maintenance-tickets", "/cities", "/cities/agreements"]) {
      assert.equal((await request(endpoint, { token })).status, 200, endpoint);
    }
    const analytics = await (await request("/admin/analytics/dashboard", { token })).json();
    assert(analytics.partnership.recentNotifications.some((item) => item.id === notice.id));
    assert.equal((await request("/admin/universities", { token, method: "POST", body: { name: "universidade são josé", cityId: city.id } })).status, 409);
    assert.equal((await request("/admin/pickup-points", { token, method: "POST", body: { name: "praça são josé", cityId: city.id, type: "ida" } })).status, 409);
    assert.equal((await request(`/admin/universities/${university.id}`, { token, method: "PATCH", body: { name: "Universidade São José" } })).status, 200);
    assert.equal((await request(`/admin/pickup-points/${point.id}`, { token, method: "PATCH", body: { name: "Praça São José" } })).status, 200);
    assert.equal((await request("/routes/available", { token: sessions.student.accessToken })).status, 200);
    assert.equal((await request("/driver/routes", { token: sessions.driver.accessToken })).status, 200);
    assert.equal((await request("/admin/users", { token: sessions.student.accessToken })).status, 403);
    await require("./checkTripFlows.cjs")({ prisma, request, student, driver, city, university, point, vehicle, schedule, route, studentToken: sessions.student.accessToken, driverToken: sessions.driver.accessToken });
    await require("./checkCapacityStaff.cjs")({ prisma, request, student, driver, city, university, point, vehicle, schedule, route, studentToken: sessions.student.accessToken, driverToken: sessions.driver.accessToken, adminToken: token });
    await require("./checkOperationalFlows.cjs")({ prisma, request, student, driver, city, university, point, vehicle, schedule, route, studentToken: sessions.student.accessToken, driverToken: sessions.driver.accessToken, adminToken: token, mail });
    await require("./checkNotifications.cjs")({ databaseUrl, prisma, request, city });
    await require("./checkIntegrationFlows.cjs")({ prisma, request, url });
    if (process.env.RUN_BROWSER_CHECK === "1") await require("./checkBrowserFlows.cjs")({ prisma, url, frontendPort, admin, driver, city, university, point, vehicle });
    const refreshed = await request("/auth/refresh", { method: "POST", body: { refreshToken: sessions.admin.refreshToken } });
    assert.equal(refreshed.status, 200);
    assert.equal((await request("/auth/me", { token: (await refreshed.json()).accessToken })).status, 200);
    assert.equal((await request("/auth/logout", { token, method: "POST", body: { refreshToken: sessions.admin.refreshToken } })).status, 204);
    assert.equal((await request("/auth/refresh", { method: "POST", body: { refreshToken: sessions.admin.refreshToken } })).status, 401);
    console.log("PASS: SQLite CRUD, Json, enums, Bytes, relacionamentos, integridade, CORS, JWT, perfis, APIs e comparação de nomes acentuados.");
    console.log("Validação isolada em banco temporário; dev.db e seus usuários não foram alterados pelo teste.");
  } finally {
    if (server && server.exitCode === null) {
      const exited = new Promise((resolve) => server.once("exit", resolve));
      server.kill();
      await exited;
    }
    await prisma.$disconnect();
    await mail.close();
  }
}

main().catch((error) => { console.error(error?.message || error?.name || "Falha de validação sem mensagem."); process.exitCode = 1; });
