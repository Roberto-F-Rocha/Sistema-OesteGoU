const assert = require("node:assert/strict");
const http = require("node:http");
const crypto = require("node:crypto");
const jwt = require("jsonwebtoken");
const { io: client } = require("../../Front-end/node_modules/socket.io-client");

module.exports = async function checkNotifications({ databaseUrl, prisma, request, city }) {
  // All Web Push is mocked here, before importing any application delivery service.
  const webpush = require("web-push"); const originalSend = webpush.sendNotification;
  const originalDatabase = process.env.DATABASE_URL; process.env.DATABASE_URL = databaseUrl;
  const calls = []; const sockets = []; let server; let io; let appPrisma; let originalPrisma;
  webpush.sendNotification = async (subscription, json) => {
    const payload = JSON.parse(json); calls.push({ endpoint: subscription.endpoint, payload });
    if (subscription.endpoint.endsWith("/expired")) throw Object.assign(new Error("fixture"), { statusCode: 410 });
    if (subscription.endpoint.endsWith("/unavailable")) throw Object.assign(new Error("fixture"), { statusCode: 503 });
    return { statusCode: 201 };
  };
  try {
    const prismaModule = require("../dist/lib/prisma"); originalPrisma = prismaModule.prisma;
    appPrisma = new (require("@prisma/client").PrismaClient)({ datasources: { db: { url: databaseUrl } } });
    prismaModule.prisma = appPrisma;
    const service = require("../dist/services/notificationService");
    const socketModule = require("../dist/lib/socket");
    const reader = require("../dist/controllers/notificationController");
    server = http.createServer(); io = socketModule.initSocket(server);
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    const fixture = await prisma.user.create({ data: { nome: "Notificações teste", email: "notifications@test.invalid", senha: "unused", role: "student", cityId: city.id } });
    const outsider = await prisma.user.create({ data: { nome: "Destinatário separado", email: "notification-other@test.invalid", senha: "unused", role: "driver", cityId: city.id } });
    function token(user) { return jwt.sign({ id: user.id, role: user.role, cityId: user.cityId, version: 0 }, process.env.JWT_ACCESS_SECRET, { expiresIn: "15m" }); }
    async function connect(user) {
      const socket = client(`http://127.0.0.1:${server.address().port}`, { auth: { token: token(user) }, transports: ["websocket"], reconnection: false }); sockets.push(socket);
      await new Promise((resolve, reject) => { socket.once("connect", resolve); socket.once("connect_error", reject); }); return socket;
    }
    const a = await connect(fixture); const b = await connect(fixture); const other = await connect(outsider);
    const received = []; const second = []; const foreign = []; const readEvents = [];
    a.on("notification:new", (item) => received.push(item)); b.on("notification:new", (item) => second.push(item)); other.on("notification:new", (item) => foreign.push(item)); b.on("notification:read", (item) => readEvents.push(item));
    const tick = () => new Promise((resolve) => setTimeout(resolve, 80));
    const key = crypto.createECDH("prime256v1"); key.generateKeys();
    for (const suffix of ["ok", "expired", "unavailable"]) await prisma.pushSubscription.create({ data: { userId: fixture.id, endpoint: `https://push.fixture.invalid/${suffix}`, p256dh: key.getPublicKey().toString("base64url"), auth: crypto.randomBytes(16).toString("base64url") } });
    const notice = await service.createNotification({ userId: fixture.id, title: "Aviso teste", message: "Canal único", metadata: { source: "operation" } }); await tick();
    assert.equal(received.length, 1); assert.equal(second.length, 1); assert.equal(foreign.length, 0);
    assert.equal(received[0].id, notice.id); assert.equal(notice.link, "/aluno/notificacoes");
    assert.equal(calls.length, 3); assert(calls.every((call) => call.payload.notificationId === notice.id));
    assert.equal(await prisma.pushSubscription.count({ where: { userId: fixture.id } }), 2, "410 removido; 503 preservado para próximo envio");
    assert(await prisma.notification.findUnique({ where: { id: notice.id } }), "falha de push não perde aviso interno");
    await prisma.pushSubscription.deleteMany({ where: { userId: fixture.id } });
    await service.notifyUsers([fixture.id, fixture.id], { title: "Lote", message: "Sem duplicação" }); await tick();
    assert.equal(received.length, 2); assert(received.every((item) => Number.isInteger(item.id)));
    async function invoke(fn, user, { params = {}, query = {} } = {}) {
      const result = { status: 200 }; const res = { status(code) { result.status = code; return res; }, json(body) { result.body = body; return res; }, send() { return res; } };
      await fn({ user, params, query }, res); return result;
    }
    assert.equal((await invoke(reader.markNotificationAsRead, outsider, { params: { id: notice.id } })).status, 404);
    await invoke(reader.markNotificationAsRead, fixture, { params: { id: notice.id } }); await tick(); assert.equal(readEvents[0].id, notice.id);
    const readAt = (await prisma.notification.findUnique({ where: { id: notice.id } })).readAt;
    await invoke(reader.markNotificationAsRead, fixture, { params: { id: notice.id } });
    assert.equal((await prisma.notification.findUnique({ where: { id: notice.id } })).readAt.getTime(), readAt.getTime());
    await prisma.notification.createMany({ data: Array.from({ length: 105 }, (_, i) => ({ userId: fixture.id, title: `Página ${i}`, message: "Histórico" })) });
    const page = await (await request("/notifications/my", { token: token(fixture) })).json();
    assert.equal(page.notifications.length, 100); assert.equal(page.unreadCount, 106); assert(page.nextCursor);
    const next = await (await request(`/notifications/my?before=${page.nextCursor}`, { token: token(fixture) })).json();
    assert.equal(next.notifications.length, 7); assert.equal(next.nextCursor, null); assert(!next.notifications.some((item) => page.notifications.some((old) => old.id === item.id)));
    const all = await invoke(reader.markAllNotificationsAsRead, fixture); await tick(); assert(readEvents.some((event) => event.throughId === all.body.throughId));
    assert.equal(await prisma.notification.count({ where: { userId: fixture.id, readAt: null } }), 0);
    const fresh = await service.createNotification({ userId: fixture.id, title: "Após leitura", message: "Permanece não lida" }); assert(fresh.id > all.body.throughId); assert.equal(fresh.readAt, null);
    assert.equal((await request("/notifications/my?before=invalid", { token: token(fixture) })).status, 400);
    assert.equal((await request("/push/subscribe", { token: token(fixture), method: "POST", body: { endpoint: "http://insecure.invalid", keys: { auth: "a", p256dh: "b" } } })).status, 400);
    const config = await (await request("/push/config", { token: token(fixture) })).json(); assert(config.configured); assert(config.publicKey); assert(!("privateKey" in config));
    const endpoint = "https://push.fixture.invalid/account-switch"; const keys = { p256dh: key.getPublicKey().toString("base64url"), auth: crypto.randomBytes(16).toString("base64url") };
    for (const user of [fixture, outsider]) assert.equal((await request("/push/subscribe", { token: token(user), method: "POST", body: { endpoint, keys } })).status, 201);
    assert.equal((await prisma.pushSubscription.findUnique({ where: { endpoint } })).userId, outsider.id);
    await request("/push/unsubscribe", { token: token(fixture), method: "DELETE", body: { endpoint } }); assert.equal(await prisma.pushSubscription.count({ where: { endpoint } }), 1);
    await request("/push/unsubscribe", { token: token(outsider), method: "DELETE", body: { endpoint } }); assert.equal(await prisma.pushSubscription.count({ where: { endpoint } }), 0);
    const ownTest = await request("/push/test", { token: token(fixture), method: "POST", body: {} }); assert.equal(ownTest.status, 201);
    assert.equal((await prisma.notification.findUnique({ where: { id: (await ownTest.json()).notificationId } })).userId, fixture.id);
    assert.equal((await request("/push/test", { token: token(fixture), method: "POST", body: {} })).status, 429);
    const { runPushJobs } = require("../dist/jobs/pushJob");
    const day = "2030-01-07";
    const schedule = await prisma.schedule.create({ data: { time: "08:00", type: "ida" } });
    const route = await prisma.transportRoute.create({ data: { name: "Lembrete com atraso", cityId: city.id, scheduleId: schedule.id, driverId: outsider.id } });
    await prisma.reservation.create({ data: { userId: fixture.id, scheduleId: schedule.id, routeId: route.id, dayOfWeek: "Segunda", status: "confirmed" } });
    const run = await prisma.routeRun.create({ data: { routeId: route.id, serviceDate: day, driverId: outsider.id, delayMinutes: 30 } });
    const reminders = async () => (await prisma.notification.findMany({ where: { userId: fixture.id } })).filter((item) => item.metadata?.source === "trip_reminder");
    await runPushJobs(new Date(`${day}T07:20:00-03:00`)); assert.equal((await reminders()).length, 0, "ainda faltam 70 minutos com o atraso");
    await runPushJobs(new Date(`${day}T07:40:00-03:00`)); assert.equal((await reminders()).length, 1);
    assert((await reminders())[0].message.includes("08:30"));
    await runPushJobs(new Date(`${day}T07:45:00-03:00`)); assert.equal((await reminders()).length, 1, "cron não repete lembrete");
    await prisma.routeRun.update({ where: { id: run.id }, data: { delayMinutes: 40, boardingState: "closed" } });
    await runPushJobs(new Date(`${day}T07:50:00-03:00`)); assert.equal((await reminders()).length, 1, "embarque encerrado não recebe lembrete");
    await prisma.routeRun.update({ where: { id: run.id }, data: { boardingState: "pending" } });
    await prisma.suspension.create({ data: { cityId: city.id, startsOn: day, endsOn: day, reason: "Teste suspensão", routeIds: [route.id] } });
    await runPushJobs(new Date(`${day}T07:55:00-03:00`)); assert.equal((await reminders()).length, 1, "transporte suspenso não recebe lembrete");
    console.log("PASS: notificações persistidas, Socket.IO entre abas, isolamento de destinatários, envio único, push 410/503, paginação, leitura idempotente e troca de conta.");
    console.log("PASS: lembrete por data considera atraso, não duplica e respeita suspensão/embarque encerrado.");
  } finally {
    webpush.sendNotification = originalSend;
    sockets.forEach((socket) => socket.disconnect());
    if (io) await new Promise((resolve) => io.close(resolve));
    if (appPrisma) await appPrisma.$disconnect();
    if (originalPrisma) require("../dist/lib/prisma").prisma = originalPrisma;
    if (originalDatabase === undefined) delete process.env.DATABASE_URL; else process.env.DATABASE_URL = originalDatabase;
  }
};
