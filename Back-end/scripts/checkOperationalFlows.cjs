const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const jwt = require("jsonwebtoken");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const ExcelJS = require("exceljs");
const { localDate, addDays, weekDay, departureAt } = require("../dist/utils/tripDate");

module.exports = async function checkOperationalFlows({ prisma, request, student, driver, city, university, point, vehicle, schedule, route, studentToken, driverToken, adminToken, mail }) {
  const tokenFor = (user) => jwt.sign({ id: user.id, role: user.role, cityId: user.cityId, version: user.authVersion ?? 0 }, process.env.JWT_ACCESS_SECRET, { expiresIn: "15m" });
  const send = (endpoint, token, body, method = "POST") => request(endpoint, { token, body, method });
  async function expect(response, status, message) { if (response.status !== status) { let detail = ""; try { detail = (await response.json()).error ?? ""; } catch {} assert.fail(`${message}: HTTP ${response.status}, esperado ${status}. ${detail}`); } return response; }
  const newUser = (name, role = "student", cityId = city.id) => prisma.user.create({ data: { nome: name, email: `${crypto.randomUUID()}@test.invalid`, senha: "unused-fixture", role, cityId } });
  const otherCity = await prisma.city.create({ data: { name: "Município parceiro operacional", state: "RN" } });
  const partnerAdmin = await newUser("Admin parceiro", "admin", otherCity.id); const partnerToken = tokenFor(partnerAdmin);
  const newDriver = await newUser("Motorista substituto", "driver"); const substituteToken = tokenFor(newDriver);
  const otherStudent = await newUser("Aluno não embarcou"); const warnedStudent = await newUser("Aluno avisou ausência"); const extraStudent = await newUser("Aluno PCD excepcional");
  await prisma.user.update({ where: { id: extraStudent.id }, data: { accessibilityCategories: ["pcd"] } });
  const today = localDate(); const future = addDays(today, 4); const later = addDays(today, 5);
  const newVehicle = await prisma.vehicle.create({ data: { plate: "NEW0001", capacity: 1, cityId: city.id } });
  let response = await request(`/operations/runs?date=${future}`, { token: adminToken }); await expect(response, 200, "listar viagens operacionais");
  let run = (await response.json()).find((item) => item.routeId === route.id); assert(run);
  await expect(await send(`/admin/runs/${run.id}/substitution`, partnerToken, { driverId: newDriver.id, vehicleId: newVehicle.id, reason: "Teste substituição" }, "PATCH"), 400, "outro município não substitui");
  await expect(await send(`/admin/runs/${run.id}/substitution`, driverToken, { reason: "Teste motorista" }, "PATCH"), 403, "motorista não substitui");
  await expect(await send(`/admin/runs/${run.id}/substitution`, adminToken, { driverId: newDriver.id, vehicleId: newVehicle.id, reason: "Substituição pontual de teste" }, "PATCH"), 200, "substituir uma data");
  assert.equal((await prisma.transportRoute.findUnique({ where: { id: route.id } })).driverId, driver.id);
  assert.equal((await (await request(`/driver/routes?date=${future}`, { token: driverToken })).json()).some((item) => item.id === route.id), false);
  assert.equal((await (await request(`/driver/routes?date=${future}`, { token: substituteToken })).json()).some((item) => item.id === route.id), true);
  await request(`/operations/runs?date=${later}`, { token: adminToken });
  assert.equal((await prisma.routeRun.findUnique({ where: { routeId_serviceDate: { routeId: route.id, serviceDate: later } } })).driverId, driver.id);

  const suspensionTripPlan = await prisma.reservation.create({ data: { userId: warnedStudent.id, scheduleId: schedule.id, routeId: route.id, status: "confirmed", dayOfWeek: weekDay(future) } });
  await request(`/my-trips?date=${future}`, { token: tokenFor(warnedStudent) });
  const tripToPreserve = await prisma.tripOccurrence.findUnique({ where: { reservationId_serviceDate: { reservationId: suspensionTripPlan.id, serviceDate: future } } });
  await expect(await send(`/trips/${tripToPreserve.id}/attendance`, tokenFor(warnedStudent), { action: "cancel" }, "PATCH"), 200, "ausência antes da suspensão");
  response = await send("/admin/suspensions", adminToken, { startsOn: future, endsOn: later, routeIds: [route.id], reason: "Recesso de teste" }); await expect(response, 201, "suspensão por período"); const suspension = await response.json();
  const calendarDriverNotice = (await prisma.notification.findMany({ where: { userId: newDriver.id } })).find((item) => item.metadata?.suspensionId === suspension.id);
  assert(calendarDriverNotice?.link.startsWith("/motorista/embarque"));
  assert.equal((await (await request(`/my-trips?date=${future}`, { token: tokenFor(warnedStudent) })).json()).find((trip) => trip.id === tripToPreserve.id).operation.suspended, true);
  await expect(await send(`/admin/suspensions/${suspension.id}/revoke`, partnerToken, {}, "PATCH"), 400, "parceiro não restaura suspensão");
  await expect(await send(`/admin/suspensions/${suspension.id}/revoke`, adminToken, {}, "PATCH"), 200, "retomar sem apagar ausência");
  assert.equal((await prisma.tripOccurrence.findUnique({ where: { id: tripToPreserve.id } })).status, "canceled");
  assert.equal((await prisma.reservation.findUnique({ where: { id: suspensionTripPlan.id } })).status, "confirmed");

  const highTicket = async (title) => { const r = await send("/maintenance-tickets", driverToken, { vehicleId: vehicle.id, title, description: "Problema grave para teste isolado", severity: "high" }); await expect(r, 201, "abrir chamado grave"); return r.json(); };
  const t1 = await highTicket("Freio em manutenção"); const t2 = await highTicket("Segundo problema grave");
  assert.equal((await prisma.vehicle.findUnique({ where: { id: vehicle.id } })).maintenanceBlocked, true);
  await expect(await send(`/maintenance-tickets/${t1.id}`, adminToken, { status: "resolved", resolution: "Revisado" }, "PATCH"), 200, "resolver um dos problemas");
  assert.equal((await prisma.vehicle.findUnique({ where: { id: vehicle.id } })).maintenanceBlocked, true);
  await expect(await send(`/maintenance-tickets/${t2.id}`, adminToken, { status: "resolved", resolution: "Revisado" }, "PATCH"), 200, "resolver último problema");
  assert.equal((await prisma.vehicle.findUnique({ where: { id: vehicle.id } })).maintenanceBlocked, false);

  await request(`/operations/runs?date=${today}`, { token: adminToken });
  const todayRun = await prisma.routeRun.findUnique({ where: { routeId_serviceDate: { routeId: route.id, serviceDate: today } } });
  const fixtures = [];
  for (const user of [student, otherStudent, warnedStudent]) {
    const plan = await prisma.reservation.create({ data: { userId: user.id, scheduleId: schedule.id, routeId: route.id, status: "canceled" } });
    fixtures.push(await prisma.tripOccurrence.create({ data: { reservationId: plan.id, userId: user.id, userCityIdSnapshot: city.id, scheduleId: schedule.id, routeId: route.id, serviceDate: today, departureAt: departureAt(today, "08:00"), dayOfWeek: weekDay(today), status: user.id === warnedStudent.id ? "canceled" : "confirmed", changeReason: user.id === warnedStudent.id ? "student_absence" : null } }));
  }
  response = await request(`/trips/${fixtures[0].id}/qr`, { token: studentToken }); await expect(response, 200, "QR por viagem/data"); const qr = await response.json(); assert(qr.image.startsWith("data:image/png;base64,"));
  await expect(await send(`/driver/runs/${todayRun.id}/boardings`, driverToken, { method: "qr", token: qr.token }), 400, "não embarca antes de abrir");
  await expect(await send(`/driver/runs/${todayRun.id}/boarding-state`, substituteToken, { action: "open" }), 400, "somente motorista escalado abre");
  await expect(await send(`/driver/runs/${todayRun.id}/boarding-state`, driverToken, { action: "open" }), 200, "abrir embarque");
  await expect(await send(`/driver/runs/${todayRun.id}/boardings`, substituteToken, { method: "qr", token: qr.token }), 400, "somente motorista escalado lê");
  await expect(await send(`/driver/runs/${todayRun.id}/boardings`, driverToken, { method: "qr", token: qr.token }), 201, "embarque por QR");
  await expect(await send(`/driver/runs/${todayRun.id}/boardings`, driverToken, { method: "qr", token: qr.token }), 400, "rejeitar reutilização");
  await expect(await send(`/driver/runs/${todayRun.id}/boardings`, driverToken, { method: "manual", userId: extraStudent.id, justification: "Sem celular no embarque" }), 201, "inclusão excepcional com justificativa");
  const currentRuns = await (await request(`/operations/runs?date=${today}`, { token: driverToken })).json();
  const extra = currentRuns.find((item) => item.id === todayRun.id).passengers.find((trip) => trip.userId === extraStudent.id);
  assert.equal(extra.noPriority, false); assert.equal(extra.hasPriority, true);
  await expect(await send(`/operations/runs/${todayRun.id}/delay`, driverToken, { delayMinutes: 20, note: "Atraso informado no teste" }), 200, "aviso de atraso");
  await expect(await send(`/driver/runs/${todayRun.id}/boarding-state`, driverToken, { action: "close" }), 200, "encerrar embarque");
  assert.equal((await prisma.tripOccurrence.findUnique({ where: { id: fixtures[1].id } })).status, "absent");
  assert.equal((await prisma.tripOccurrence.findUnique({ where: { id: fixtures[2].id } })).status, "canceled");
  assert.equal(await prisma.boardingRecord.count({ where: { runId: todayRun.id } }), 2);

  response = await send("/admin/enrollment-periods", adminToken, { name: "Semestre de teste", startsOn: addDays(today, -5), dueOn: addDays(today, -1) }); await expect(response, 201, "abrir renovação"); const period = await response.json();
  const req = await prisma.enrollmentRequirement.findUnique({ where: { periodId_userId: { periodId: period.id, userId: otherStudent.id } } });
  await request("/admin/enrollment-periods", { token: adminToken });
  const overdue = (await prisma.notification.findMany()).filter((item) => item.metadata?.source === "enrollment_overdue");
  assert(overdue.some((item) => item.userId === otherStudent.id)); assert(overdue.some((item) => item.userId !== otherStudent.id));
  assert.equal((await prisma.user.findUnique({ where: { id: otherStudent.id } })).status, "active", "prazo não suspende acesso");
  await request("/admin/enrollment-periods", { token: adminToken });
  assert.equal((await prisma.notification.findMany()).filter((item) => item.metadata?.source === "enrollment_overdue").length, overdue.length, "aviso de atraso não duplica");
  const form = new FormData(); form.append("type", "enrollment_proof"); form.append("enrollmentRequirementId", String(req.id)); form.append("file", new Blob(["%PDF-1.4\nComprovante de teste\n%%EOF"], { type: "application/pdf" }), "matricula.pdf");
  response = await request("/upload", { token: tokenFor(otherStudent), method: "POST", form }); await expect(response, 201, "enviar renovação"); const document = await response.json();
  await expect(await send(`/admin/documents/${document.id}/review`, adminToken, { status: "approved" }, "PATCH"), 200, "aprovar renovação");
  assert.equal((await prisma.enrollmentRequirement.findUnique({ where: { id: req.id } })).status, "approved");
  const pending = await newUser("Aluno pendente"); await prisma.user.update({ where: { id: pending.id }, data: { status: "pending" } });
  const proof = await prisma.userDocument.create({ data: { userId: pending.id, type: "enrollment_proof", fileName: "proof.pdf", mimeType: "application/pdf", sizeBytes: 1, fileData: Buffer.from([1]) } });
  await expect(await send(`/admin/documents/${proof.id}/review`, adminToken, { status: "approved" }, "PATCH"), 200, "comprovante libera pendente");
  assert.equal((await prisma.user.findUnique({ where: { id: pending.id } })).status, "active");

  await expect(await send("/students/me/profile", tokenFor(otherStudent), { nome: "Nome atualizado", phone: "84999999999" }, "PATCH"), 200, "editar campos permitidos");
  await expect(await send("/students/me/profile", tokenFor(otherStudent), { nome: "Tentativa", email: "forbidden@test.invalid" }, "PATCH"), 400, "proibir e-mail direto");
  response = await send("/students/requests", tokenFor(otherStudent), { kind: "profile", proposedData: { institution: "Instituição corrigida" } }); await expect(response, 201, "solicitar alteração"); const change = await response.json();
  assert.equal((await prisma.user.findUnique({ where: { id: otherStudent.id } })).institution, null);
  await expect(await send(`/admin/student-requests/${change.id}`, partnerToken, { status: "approved", note: "Não autorizado" }, "PATCH"), 400, "parceiro não aprova perfil");
  await expect(await send(`/admin/student-requests/${change.id}`, adminToken, { status: "approved", note: "Conferido com aluno" }, "PATCH"), 200, "aprovar alteração");
  assert.equal((await prisma.user.findUnique({ where: { id: otherStudent.id } })).institution, "Instituição corrigida");
  const oldFuturePlan = await prisma.reservation.create({ data: { userId: otherStudent.id, scheduleId: schedule.id, routeId: route.id, dayOfWeek: weekDay(later), status: "confirmed" } });
  await request(`/my-trips?date=${later}`, { token: tokenFor(otherStudent) });
  const oldFutureTrip = await prisma.tripOccurrence.findUnique({ where: { reservationId_serviceDate: { reservationId: oldFuturePlan.id, serviceDate: later } } }); assert(oldFutureTrip);
  response = await send("/students/requests", tokenFor(otherStudent), { kind: "transfer", targetCityId: otherCity.id }); await expect(response, 201, "solicitar transferência"); const transfer = await response.json();
  assert.equal((await prisma.user.findUnique({ where: { id: otherStudent.id } })).cityId, city.id);
  assert.equal((await prisma.tripOccurrence.findUnique({ where: { id: oldFutureTrip.id } })).status, "confirmed", "transferência pendente mantém viagem");
  await expect(await send(`/admin/student-requests/${transfer.id}`, adminToken, { status: "approved", note: "Origem não aprova" }, "PATCH"), 400, "somente destino aprova");
  await expect(await send(`/admin/student-requests/${transfer.id}`, partnerToken, { status: "approved", note: "Destino aprovou" }, "PATCH"), 200, "aprovar transferência");
  assert.equal((await prisma.user.findUnique({ where: { id: otherStudent.id } })).cityId, otherCity.id);
  assert.equal((await prisma.tripOccurrence.findUnique({ where: { id: oldFutureTrip.id } })).status, "canceled", "aprovação retira viagem futura anterior");
  assert.equal((await prisma.tripOccurrence.findUnique({ where: { id: oldFutureTrip.id } })).userCityIdSnapshot, city.id);
  assert.equal((await prisma.reservation.findUnique({ where: { id: oldFuturePlan.id } })).status, "canceled");
  assert(await prisma.tripOccurrence.count({ where: { userId: otherStudent.id } }), "histórico preservado");

  response = await send("/cities/agreements", adminToken, { partnerCityId: otherCity.id, title: "Parceria teste" }); await expect(response, 201, "solicitar parceria"); const agreement = await response.json();
  await expect(await send(`/cities/agreements/${agreement.id}`, adminToken, { status: "active" }, "PATCH"), 400, "solicitante não autoaprova");
  await expect(await send(`/cities/agreements/${agreement.id}`, partnerToken, { status: "active" }, "PATCH"), 200, "parceiro aceita");
  await expect(await send(`/cities/agreements/${agreement.id}/routes`, adminToken, { routeIds: [route.id] }, "PATCH"), 200, "selecionar rotas próprias");
  await expect(await send(`/cities/agreements/${agreement.id}/routes`, partnerToken, { routeIds: [route.id] }, "PATCH"), 400, "não compartilhar rota de outro");
  const transferred = await prisma.user.findUnique({ where: { id: otherStudent.id } }); const transferredToken = tokenFor(transferred);
  assert((await (await request(`/routes/available?date=${future}`, { token: transferredToken })).json()).some((item) => item.id === route.id));
  response = await send("/reservations", transferredToken, { scheduleId: schedule.id, routeId: route.id, pickupPointId: point.id, dayOfWeek: weekDay(future) }); await expect(response, 201, "agendar rota parceira"); const partnerPlan = await response.json();
  await request(`/my-trips?date=${future}`, { token: transferredToken });
  const partnerTrip = await prisma.tripOccurrence.findUnique({ where: { reservationId_serviceDate: { reservationId: partnerPlan.id, serviceDate: future } } }); assert(partnerTrip);
  await prisma.cityAgreement.update({ where: { id: agreement.id }, data: { startsAt: new Date(Date.now() - 20 * 86400000), endsAt: new Date(Date.now() - 86400000) } });
  await request("/cities/agreements", { token: adminToken }); assert((await prisma.cityAgreement.findUnique({ where: { id: agreement.id } })).endsAt > new Date(), "renovação automática");
  await expect(await send(`/cities/agreements/${agreement.id}`, adminToken, { status: "inactive" }, "PATCH"), 200, "encerrar parceria");
  assert((await (await request(`/my-trips?date=${future}`, { token: transferredToken })).json()).some((trip) => trip.id === partnerTrip.id), "viagem já agendada preservada");
  await request(`/my-trips?date=${addDays(future, 7)}`, { token: transferredToken });
  assert.equal(await prisma.tripOccurrence.count({ where: { reservationId: partnerPlan.id, serviceDate: addDays(future, 7) } }), 0, "não gerar novas viagens parceiras");
  assert.equal((await request("/admin/users", { token: partnerToken })).status, 200);
  assert(!(await (await request("/admin/users", { token: partnerToken })).json()).some((user) => user.id === student.id), "não compartilhar gestão de alunos");

  response = await send("/auth/forgot-password", undefined, { email: student.email }); await expect(response, 202, "envio SMTP real em servidor de teste local");
  assert.equal(mail.messages.length, 1); const raw = mail.messages[0].replace(/=\r\n/g, "").replace(/=3D/g, "="); const resetToken = /#token=([A-Za-z0-9_-]+)/.exec(raw)?.[1]; assert(resetToken);
  const newPassword = crypto.randomBytes(24).toString("base64url");
  await expect(await send("/auth/reset-password", undefined, { token: resetToken, newPassword }), 204, "redefinir por e-mail");
  await expect(await send("/auth/reset-password", undefined, { token: resetToken, newPassword }), 400, "rejeitar reutilização de link");
  assert.equal((await request("/auth/me", { token: studentToken })).status, 401, "revogar JWT anterior");
  response = await send(`/admin/users/${warnedStudent.id}/temporary-password`, adminToken, {}); await expect(response, 200, "recuperação administrativa"); assert((await response.json()).temporaryPassword);
  assert.equal((await prisma.user.findUnique({ where: { id: warnedStudent.id } })).mustChangePassword, true);

  const exports = fs.mkdtempSync(path.join(os.tmpdir(), "oestegou-reports-"));
  await expect(await send("/admin/suspensions", adminToken, { startsOn: future, endsOn: future, routeIds: [route.id], reason: "Suspensão para relatório" }), 201, "situação suspensa no relatório");
  for (const format of ["pdf", "xlsx"]) {
    response = await request(`/admin/reports?from=${today}&to=${addDays(today, 14)}&format=${format}`, { token: adminToken }); await expect(response, 200, `exportar ${format}`);
    const bytes = Buffer.from(await response.arrayBuffer()); fs.writeFileSync(path.join(exports, `report.${format}`), bytes);
    if (format === "pdf") assert.equal(bytes.subarray(0, 4).toString(), "%PDF");
    else { const workbook = new ExcelJS.Workbook(); await workbook.xlsx.load(bytes); assert.equal(workbook.worksheets.length, 9); assert(workbook.getWorksheet("Embarques").rowCount >= 5); assert.equal(workbook.getWorksheet("Viagens").getCell("A3").value, "Data"); assert(JSON.stringify(workbook.getWorksheet("Viagens").getSheetValues()).includes("Transporte suspenso")); }
  }
  response = await request("/admin/audit", { token: partnerToken }); await expect(response, 200, "auditoria municipal"); assert((await response.json()).data.every((item) => item.cityId === otherCity.id));
  assert.deepEqual(await prisma.$queryRawUnsafe("PRAGMA foreign_key_check"), []);
  console.log("PASS: calendário/retomada sem apagar ausência, substituição pontual, manutenção com múltiplos bloqueios, QR único e motorista correto, embarque excepcional PCD, faltas automáticas, atraso, matrícula, edição protegida, transferência, parcerias/renovação/encerramento, SMTP local, recuperação de senha, exportações PDF/Excel e auditoria municipal.");
  console.log(`Artefatos de teste PDF/Excel: ${exports}`);
};
