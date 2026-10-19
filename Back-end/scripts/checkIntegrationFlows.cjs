const assert = require("node:assert/strict");
const jwt = require("jsonwebtoken");
const { localDate, addDays, weekDay, departureAt } = require("../dist/utils/tripDate");

module.exports = async function checkIntegrationFlows({ prisma, request, url }) {
  const { io } = require("../../Front-end/node_modules/socket.io-client");
  const city = await prisma.city.create({ data: { name: "Integração principal", state: "RN" } });
  const otherCity = await prisma.city.create({ data: { name: "Integração externa", state: "RN" } });
  async function account(role, suffix, cityId = city.id) { return prisma.user.create({ data: { nome: `Integração ${suffix}`, email: `integration-${suffix}@test.invalid`, senha: "unused", role, cityId } }); }
  const admin = await account("admin", "admin"); const student = await account("student", "student");
  const driver = await account("driver", "driver"); const driver2 = await account("driver", "driver2"); const foreign = await account("driver", "foreign", otherCity.id);
  const token = (user) => jwt.sign({ id: user.id, role: user.role, cityId: user.cityId, version: 0 }, process.env.JWT_ACCESS_SECRET, { expiresIn: "15m" });
  const adminToken = token(admin); const studentToken = token(student); const driverToken = token(driver); const driver2Token = token(driver2);
  const options = await request("/registration/options"); assert.equal(options.status, 200);
  const locations = await request("/locations/cities?q=Sao%20Paulo&state=SP"); assert.equal(locations.status, 200);
  const matchingCities = await locations.json(); assert(matchingCities.some((item) => item.name === "São Paulo" && item.state === "SP"));
  assert(matchingCities.every((item) => Object.keys(item).sort().join(",") === "name,state"));
  assert.equal((await request("/locations/cities?state=INVALID" )).status, 400);
  const catalogs = await options.json(); assert(catalogs.cities.some((item) => item.id === city.id)); assert(Array.isArray(catalogs.institutions)); assert(!JSON.stringify(catalogs).includes("@test.invalid"));
  const university = await prisma.university.create({ data: { name: "Universidade integração", cityId: city.id } });
  const vehicle = await prisma.vehicle.create({ data: { plate: "INT0001", name: "Nome temporário", model: "Modelo temporário", capacity: 20, cityId: city.id } });
  const spare = await prisma.vehicle.create({ data: { plate: "INT0002", capacity: 30, cityId: city.id } });
  const point = await prisma.pickupPoint.create({ data: { name: "Ponto integração", address: "Endereço temporário", cityId: city.id } });
  const inactive = await request("/admin/vehicles", { token: adminToken, method: "POST", body: { plate: " int0003 ", capacity: 12, active: false } }); assert.equal(inactive.status, 201); const parked = await inactive.json(); assert.equal(parked.active, false); assert.equal(parked.plate, "INT0003");
  let response = await request(`/admin/vehicles/${vehicle.id}`, { token: adminToken, method: "PATCH", body: { name: null, model: null } }); assert.equal(response.status, 200);
  assert.equal((await response.json()).name, null); assert.equal((await prisma.vehicle.findUnique({ where: { id: vehicle.id } })).model, null);
  response = await request(`/admin/pickup-points/${point.id}`, { token: adminToken, method: "PATCH", body: { address: null } }); assert.equal(response.status, 200); assert.equal((await response.json()).address, null);
  response = await request(`/admin/pickup-points/${point.id}`, { token: adminToken, method: "PATCH", body: { addressCity: "Cidade de endereço", addressState: "RN", street: "Rua dinâmica", neighborhood: "Centro", number: "12", cep: "59820-000" } }); assert.equal(response.status, 200);
  assert.equal((await response.json()).street, "Rua dinâmica");
  response = await request(`/admin/pickup-points/${point.id}`, { token: adminToken, method: "PATCH", body: { name: "Ponto integração" } }); assert.equal(response.status, 200);
  assert.equal((await response.json()).cep, "59820-000", "alteração parcial preserva endereço estruturado");
  assert.equal((await request(`/admin/pickup-points/${point.id}`, { token: adminToken, method: "PATCH", body: { cep: "INVALID" } })).status, 400);
  const schedule = await prisma.schedule.create({ data: { time: "08:00", type: "ida", universityId: university.id } });
  const route = await prisma.transportRoute.create({ data: { name: "Rota integração", cityId: city.id, driverId: driver.id, vehicleId: vehicle.id, scheduleId: schedule.id, points: { create: { pickupPointId: point.id } } } });
  const date = addDays(localDate(), 2); const plan = await prisma.reservation.create({ data: { userId: student.id, scheduleId: schedule.id, routeId: route.id, dayOfWeek: weekDay(date), status: "confirmed" } });
  response = await request(`/my-trips?date=${date}`, { token: studentToken }); assert.equal(response.status, 200); const datedTrip = (await response.json()).find((item) => item.reservationId === plan.id); assert(datedTrip);
  const run = await prisma.routeRun.findUnique({ where: { routeId_serviceDate: { routeId: route.id, serviceDate: date } } });
  response = await request(`/admin/runs/${run.id}/substitution`, { token: adminToken, method: "PATCH", body: { driverId: driver2.id, vehicleId: spare.id, reason: "Substituição teste de integração" } }); assert.equal(response.status, 200);
  const available = await (await request(`/routes/available?date=${date}`, { token: studentToken })).json(); const chosen = available.find((item) => item.id === route.id);
  assert.equal(chosen.driver.id, driver2.id); assert.equal(chosen.vehicle.id, spare.id); assert.equal(chosen.operation.id, run.id);
  const weekly = await (await request(`/routes/available?date=${date}&scope=weekly`, { token: studentToken })).json(); assert.equal(weekly.find((item) => item.id === route.id).driver.id, driver.id);
  const historyDate = addDays(localDate(), -1);
  const history = await prisma.tripOccurrence.create({ data: { userId: student.id, userCityIdSnapshot: city.id, reservationId: plan.id, routeId: route.id, scheduleId: schedule.id, dayOfWeek: weekDay(historyDate), serviceDate: historyDate, departureAt: departureAt(historyDate, "08:00"), status: "confirmed" } });
  const lockedDeparture = new Date(Date.now() + 10 * 60000);
  const locked = localDate(lockedDeparture) === localDate() ? await prisma.tripOccurrence.create({ data: { userId: student.id, userCityIdSnapshot: city.id, reservationId: plan.id, routeId: route.id, scheduleId: schedule.id, dayOfWeek: weekDay(localDate()), serviceDate: localDate(), departureAt: lockedDeparture, status: "confirmed" } }) : null;
  response = await request(`/admin/routes/${route.id}/complete`, { token: adminToken, method: "PATCH", body: { name: route.name, time: "09:15", type: "ida", universityId: university.id, vehicleId: vehicle.id, driverId: driver.id, pointIds: [point.id], active: true } }); assert.equal(response.status, 200, await response.clone().text());
  const updatedRoute = await response.json(); assert.notEqual(updatedRoute.scheduleId, schedule.id); assert.equal((await prisma.schedule.findUnique({ where: { id: schedule.id } })).time, "08:00");
  assert.equal((await prisma.tripOccurrence.findUnique({ where: { id: history.id } })).scheduleId, schedule.id);
  const changedTrip = await prisma.tripOccurrence.findUnique({ where: { id: datedTrip.id } }); assert.equal(changedTrip.scheduleId, updatedRoute.scheduleId); assert.equal(changedTrip.departureAt.getTime(), departureAt(date, "09:15").getTime());
  assert.equal((await prisma.reservation.findUnique({ where: { id: plan.id } })).scheduleId, updatedRoute.scheduleId);
  if (locked) {
    const unchanged = await prisma.tripOccurrence.findUnique({ where: { id: locked.id } }); assert.equal(unchanged.scheduleId, schedule.id); assert.equal(unchanged.departureAt.getTime(), lockedDeparture.getTime());
    const actualTime = new Intl.DateTimeFormat("en-GB", { timeZone: "America/Fortaleza", hour: "2-digit", minute: "2-digit" }).format(lockedDeparture);
    const todayDriver = await (await request(`/driver/routes?date=${localDate()}`, { token: driverToken })).json(); assert.equal(todayDriver.find((item) => item.id === route.id).schedule.time, actualTime, "motorista vê o horário preservado da viagem, não o novo horário da grade");
    const todayStudent = await (await request(`/routes/available?date=${localDate()}`, { token: studentToken })).json(); assert.equal(todayStudent.find((item) => item.id === route.id).schedule.time, actualTime);
    await prisma.user.createMany({ data: Array.from({ length: 31 }, (_, index) => ({ nome: `Aluno externo ${index}`, email: `search-outsider-${index}@test.invalid`, senha: "unused", role: "student", cityId: otherCity.id })) });
    const eligible = await prisma.user.create({ data: { nome: "Aluno elegível busca", email: "search-eligible@test.invalid", senha: "unused", role: "student", cityId: city.id } });
    const todayRun = await prisma.routeRun.findUnique({ where: { routeId_serviceDate: { routeId: route.id, serviceDate: localDate() } } });
    const search = await request(`/driver/runs/${todayRun.id}/students?q=Aluno`, { token: driverToken }); assert.equal(search.status, 200); const results = await search.json(); assert(results.some((item) => item.id === eligible.id)); assert(results.every((item) => item.id === eligible.id));
  }
  assert.equal((await prisma.routeRun.findUnique({ where: { id: run.id } })).driverId, driver2.id, "substituição por data preservada ao editar a rota permanente");
  const sockets = [];
  try {
    async function connect(user) { const socket = io(url, { auth: { token: token(user) }, transports: ["websocket"], reconnection: false }); sockets.push(socket); await new Promise((resolve, reject) => { socket.once("connect", resolve); socket.once("connect_error", reject); }); return socket; }
    const ownSocket = await connect(driver); const otherSocket = await connect(driver2); const adminSocket = await connect(admin);
    const ownEvents = []; const otherEvents = []; const adminEvents = [];
    ownSocket.on("maintenance:ticket-created", (item) => ownEvents.push(item)); otherSocket.on("maintenance:ticket-created", (item) => otherEvents.push(item)); adminSocket.on("maintenance:ticket-created", (item) => adminEvents.push(item));
    response = await request("/maintenance-tickets", { token: driverToken, method: "POST", body: { vehicleId: vehicle.id, title: "Teste integração", description: "Validação de destinatários por usuário", severity: "low" } }); assert.equal(response.status, 201);
    await new Promise((resolve) => setTimeout(resolve, 120)); assert.equal(ownEvents.length, 1); assert.equal(adminEvents.length, 1); assert.equal(otherEvents.length, 0, "outro motorista não recebe chamado privado");
  } finally { sockets.forEach((socket) => socket.disconnect()); }
  function pdf(type, requirementId) { const form = new FormData(); form.append("type", type); form.append("file", new Blob(["%PDF-1.4\n1 0 obj\n<<>>\nendobj\n%%EOF"], { type: "application/pdf" }), "integration.pdf"); if (requirementId) form.append("enrollmentRequirementId", requirementId); return form; }
  assert.equal((await request("/upload", { token: driverToken, method: "POST", form: pdf("driver_license") })).status, 403);
  assert.equal((await request("/upload", { token: studentToken, method: "POST", form: pdf("profile_photo") })).status, 400);
  assert.equal((await request(`/admin/users/${foreign.id}/documents`, { token: adminToken, method: "POST", form: pdf("driver_license") })).status, 404);
  response = await request(`/admin/users/${driver.id}/documents`, { token: adminToken, method: "POST", form: pdf("driver_license") }); assert.equal(response.status, 201); const license = await response.json(); assert.equal(license.userId, driver.id); assert.equal(license.reviewedById, admin.id); assert.equal(license.status, "approved"); assert(!("fileData" in license));
  const documents = await (await request(`/admin/documents?userId=${driver.id}`, { token: adminToken })).json(); assert(documents.some((item) => item.id === license.id)); assert(documents.every((item) => item.userId === driver.id));
  response = await request("/admin/enrollment-periods", { token: adminToken, method: "POST", body: { name: "Renovação integração", startsOn: localDate(), dueOn: date } }); assert.equal(response.status, 201);
  response = await request("/upload", { token: studentToken, method: "POST", form: pdf("enrollment_proof") }); assert.equal(response.status, 201); const proof = await response.json(); assert(proof.enrollmentRequirementId, "Meus Documentos vincula o período de renovação");
  response = await request(`/admin/documents/${proof.id}/review`, { token: adminToken, method: "PATCH", body: { status: "approved" } }); assert.equal(response.status, 200); assert.equal((await prisma.enrollmentRequirement.findUnique({ where: { id: proof.enrollmentRequirementId } })).status, "approved");
  await prisma.userDocument.createMany({ data: Array.from({ length: 205 }, (_, index) => ({ userId: student.id, type: "general", fileName: `history-${index}.pdf`, mimeType: "application/pdf", sizeBytes: 1, fileData: new Uint8Array([1]) })) });
  const historyIds = new Set(); let cursor;
  do {
    const page = await (await request(`/admin/documents?paged=1&userId=${student.id}${cursor ? `&before=${cursor}` : ""}`, { token: adminToken })).json();
    for (const document of page.documents) { assert(!("fileData" in document), "listagem contém metadados; arquivo usa endpoint protegido"); assert(!historyIds.has(document.id)); historyIds.add(document.id); }
    cursor = page.nextCursor;
  } while (cursor);
  assert.equal(historyIds.size, 206, "histórico inclui comprovante e mais de 200 documentos");
  console.log("PASS: contratos frontend/backend: catálogo real, limpeza de campos, substituição por data versus grade, edição com histórico preservado, manutenção privada, gestão administrativa de CNH e renovação por Meus Documentos.");
};
