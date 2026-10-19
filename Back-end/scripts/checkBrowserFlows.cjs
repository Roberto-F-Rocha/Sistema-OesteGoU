const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const { spawn } = require("node:child_process");
const jwt = require("jsonwebtoken");
const crypto = require("node:crypto");
const bcrypt = require("bcryptjs");
const { localDate, weekDay } = require("../dist/utils/tripDate");

module.exports = async function checkBrowserFlows({ prisma, url, frontendPort, admin, driver, city, university, point, vehicle }) {
  const { chromium } = require("../../Front-end/node_modules/playwright-core");
  const executablePath = ["C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", "C:/Program Files/Microsoft/Edge/Application/msedge.exe"].find((file) => fs.existsSync(file));
  assert(executablePath, "Edge local não encontrado para a validação visual");
  const root = path.resolve(__dirname, "../../Front-end"); const frontendUrl = `http://127.0.0.1:${frontendPort}`;
  const vite = spawn(process.execPath, [path.join(root, "node_modules/vite/bin/vite.js"), "--port", String(frontendPort), "--host", "127.0.0.1", "--strictPort"], { cwd: root, env: { ...process.env, VITE_API_URL: url, VITE_SOCKET_URL: url }, stdio: "ignore", windowsHide: true });
  let browser;
  try {
    let ready = false; for (let i = 0; i < 100; i++) { try { ready = (await fetch(frontendUrl)).ok; } catch {} if (ready) break; if (vite.exitCode !== null) throw new Error("Vite de teste encerrou"); await new Promise((resolve) => setTimeout(resolve, 100)); } assert(ready);
    browser = await chromium.launch({ executablePath, headless: true });
    const screenshots = fs.mkdtempSync(path.join(os.tmpdir(), "oestegou-browser-"));
    const errors = [];
    async function session(user) {
      const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
      const accessToken = jwt.sign({ id: user.id, role: user.role, cityId: user.cityId, version: user.authVersion ?? 0 }, process.env.JWT_ACCESS_SECRET, { expiresIn: "15m" });
      await context.addInitScript((token) => { localStorage.setItem("oestegou:accessToken", token); }, accessToken);
      const page = await context.newPage(); page.on("pageerror", (error) => errors.push(error.message)); return { context, page };
    }
    const { page: adminPage, context: adminContext } = await session(admin);
    for (const [route, title] of [["operacao", "Operação e calendário"], ["matriculas", "Matrícula e renovação"], ["solicitacoes", "Solicitações de alunos"], ["auditoria", "Auditoria"], ["relatorios", "Relatórios"]]) {
      await adminPage.goto(`${frontendUrl}/admin/${route}`); await adminPage.getByRole("heading", { name: title, exact: true }).waitFor(); await adminPage.waitForTimeout(300);
      assert.equal(await adminPage.getByRole("alert").count(), 0, `erro visível em ${route}`);
      if (route === "operacao") { await adminPage.getByRole("button", { name: "Programar suspensão" }).click(); await adminPage.getByRole("dialog").waitFor(); await adminPage.screenshot({ path: path.join(screenshots, "admin-calendario.png"), fullPage: true }); await adminPage.keyboard.press("Escape"); }
      if (route === "relatorios") { const downloadPromise = adminPage.waitForEvent("download"); await adminPage.getByRole("button", { name: "Exportar Excel" }).click(); const download = await downloadPromise; assert(download.suggestedFilename().endsWith(".xlsx")); await adminPage.screenshot({ path: path.join(screenshots, "admin-relatorios.png"), fullPage: true }); }
    }
    await adminPage.goto(`${frontendUrl}/admin/notificacoes`); await adminPage.getByRole("heading", { name: "Notificações", exact: true }).waitFor();
    await adminPage.locator("summary").filter({ hasText: "Preferências de notificações" }).click();
    await adminPage.getByRole("button", { name: /Ativar notificações neste dispositivo/ }).waitFor();
    await adminContext.close();
    const student = await prisma.user.create({ data: { nome: "Aluno navegador", email: "browser@test.invalid", senha: "unused-fixture", role: "student", cityId: city.id, accessibilityCategories: ["pcd"] } });
    const schedule = await prisma.schedule.create({ data: { time: "23:55", type: "ida", universityId: university.id } });
    const route = await prisma.transportRoute.create({ data: { name: "Rota navegador", cityId: city.id, scheduleId: schedule.id, driverId: driver.id, vehicleId: vehicle.id, points: { create: { pickupPointId: point.id } } } });
    await prisma.reservation.create({ data: { userId: student.id, scheduleId: schedule.id, routeId: route.id, status: "confirmed", dayOfWeek: weekDay(localDate()), createdAt: new Date(Date.now() - 86400000) } });
    const { page: studentPage, context: studentContext } = await session(student);
    await studentPage.goto(`${frontendUrl}/aluno`); await studentPage.getByRole("button", { name: "Apresentar QR Code para embarque" }).click();
    const qr = studentPage.getByAltText("QR Code para o motorista registrar este embarque"); await qr.waitFor(); assert(await qr.evaluate((image) => image.complete && image.naturalWidth > 0));
    const { PNG } = require("pngjs"); const { QRCodeReader, RGBLuminanceSource, HybridBinarizer, BinaryBitmap, DecodeHintType } = require("../../Front-end/node_modules/@zxing/library");
    const png = PNG.sync.read(Buffer.from((await qr.getAttribute("src")).split(",")[1], "base64"));
    const gray = new Uint8ClampedArray(png.width * png.height); for (let index = 0; index < gray.length; index++) gray[index] = (png.data[index * 4] + 2 * png.data[index * 4 + 1] + png.data[index * 4 + 2]) / 4;
    const bitmap = new BinaryBitmap(new HybridBinarizer(new RGBLuminanceSource(gray, png.width, png.height)));
    let decoded;
    try { decoded = new QRCodeReader().decode(bitmap, new Map([[DecodeHintType.TRY_HARDER, true]])).getText(); }
    catch { decoded = new QRCodeReader().decode(bitmap, new Map([[DecodeHintType.PURE_BARCODE, true]])).getText(); }
    const claims = jwt.verify(decoded, process.env.JWT_ACCESS_SECRET); assert.equal(claims.purpose, "boarding"); assert.equal(claims.userId, student.id);
    await studentPage.screenshot({ path: path.join(screenshots, "aluno-qr.png"), fullPage: true }); await studentPage.getByRole("button", { name: "Fechar", exact: true }).click();
    await studentPage.goto(`${frontendUrl}/aluno/perfil`); await studentPage.getByRole("heading", { name: "Meu cadastro", exact: true }).waitFor(); await studentPage.locator("summary").filter({ hasText: "Editar dados e endereço" }).click(); await studentPage.getByLabel("Nome", { exact: true }).waitFor();
    await studentPage.goto(`${frontendUrl}/aluno/matricula`); await studentPage.getByRole("heading", { name: "Renovação de matrícula", exact: true }).waitFor();
    const adminNoticeToken = jwt.sign({ id: admin.id, role: "admin", cityId: admin.cityId, version: admin.authVersion ?? 0 }, process.env.JWT_ACCESS_SECRET, { expiresIn: "15m" });
    async function announce(title) {
      const response = await fetch(`${url}/admin/push/send`, { method: "POST", headers: { Authorization: `Bearer ${adminNoticeToken}`, "Content-Type": "application/json" }, body: JSON.stringify({ title, message: "Teste de entrega em tempo real no navegador", target: "student" }) });
      assert.equal(response.status, 200); assert((await response.json()).success);
    }
    await studentPage.goto(`${frontendUrl}/aluno/notificacoes`); await studentPage.getByRole("heading", { name: "Notificações", exact: true }).waitFor();
    await studentPage.getByRole("main").getByText("0 não lidas", { exact: true }).waitFor();
    await announce("Aviso navegador um");
    await studentPage.getByRole("main").getByText("1 não lidas", { exact: true }).waitFor({ timeout: 5000 });
    const row = studentPage.getByRole("button").filter({ hasText: "Aviso navegador um" });
    assert.equal(await row.count(), 1, "sem duplicar aviso recebido via Socket.IO"); await row.click();
    await studentPage.getByRole("main").getByText("0 não lidas", { exact: true }).waitFor({ timeout: 5000 });
    const secondPage = await studentContext.newPage(); await secondPage.goto(`${frontendUrl}/aluno/notificacoes`); await secondPage.getByRole("heading", { name: "Notificações", exact: true }).waitFor();
    await announce("Aviso navegador duas abas"); await studentPage.getByRole("main").getByText("1 não lidas", { exact: true }).waitFor({ timeout: 5000 });
    await secondPage.getByRole("button").filter({ hasText: "Aviso navegador duas abas" }).click();
    await studentPage.getByRole("main").getByText("0 não lidas", { exact: true }).waitFor({ timeout: 5000 });
    await secondPage.close(); await studentPage.screenshot({ path: path.join(screenshots, "aluno-notificacoes.png"), fullPage: true });
    await studentContext.close();
    const { page: driverPage, context: driverContext } = await session(driver);
    const boardingReads = [];
    driverPage.on("response", async (response) => { if (response.url().includes("/operations/runs")) { try { const data = await response.json(); if (Array.isArray(data)) boardingReads.push(data.map((item) => ({ id: item.id, boardedCount: item.boardedCount, passengers: item.passengers?.map((trip) => ({ id: trip.id, boarding: Boolean(trip.boarding) })) }))); } catch {} } });
    await driverPage.goto(`${frontendUrl}/motorista/embarque`); await driverPage.getByRole("heading", { name: "Embarque e avisos", exact: true }).waitFor();
    const run = await prisma.routeRun.findUnique({ where: { routeId_serviceDate: { routeId: route.id, serviceDate: localDate() } } });
    await driverPage.getByLabel("Viagem", { exact: true }).selectOption(String(run.id)); await driverPage.getByRole("button", { name: "Abrir embarque", exact: true }).click();
    await driverPage.getByText("Embarque aberto", { exact: true }).waitFor();
    await driverPage.getByRole("button", { name: "Registrar pela lista", exact: true }).click(); await driverPage.getByLabel("Justificativa obrigatória para registro manual").fill("Sem celular durante teste no navegador");
    const responsePromise = driverPage.waitForResponse((response) => response.url().endsWith(`/driver/runs/${run.id}/boardings`) && response.request().method() === "POST");
    await driverPage.getByRole("button", { name: "Confirmar embarque manual", exact: true }).click();
    const boardingResponse = await responsePromise;
    if (boardingResponse.status() !== 201) { await driverPage.screenshot({ path: path.join(screenshots, "motorista-falha.png"), fullPage: true }); throw new Error(`Registro manual pela interface: HTTP ${boardingResponse.status()}: ${(await boardingResponse.json()).error ?? ""}`); }
    const persisted = await driverPage.evaluate(async ({ apiUrl, runId }) => { const response = await fetch(`${apiUrl}/operations/runs`, { headers: { Authorization: `Bearer ${localStorage.getItem("oestegou:accessToken")}` } }); const runs = await response.json(); const item = runs.find((run) => run.id === runId); return { count: item?.boardedCount, records: item?.passengers.map((passenger) => ({ id: passenger.id, boarding: Boolean(passenger.boarding) })) }; }, { apiUrl: url, runId: run.id });
    assert.equal(persisted.count, 1, "consulta após embarque deve refletir o registro");
    try { await driverPage.getByText(/Embarcou/).waitFor({ timeout: 6000 }); }
    catch (error) {
      await driverPage.screenshot({ path: path.join(screenshots, "motorista-falha-tardia.png"), fullPage: true });
      console.log("Diagnóstico da atualização:", JSON.stringify({ persisted, reads: boardingReads.slice(-3).map((rows) => rows.find((item) => item.id === run.id)), alerts: await driverPage.getByRole("alert").allTextContents(), capture: screenshots }));
      throw error;
    }
    await driverPage.screenshot({ path: path.join(screenshots, "motorista-embarque.png"), fullPage: true });
    await driverContext.close(); assert.deepEqual(errors, [], "erros JavaScript no navegador");
    const fixturePassword = crypto.randomBytes(24).toString("base64url"); const fixtureHash = await bcrypt.hash(fixturePassword, 10);
    const pending = await prisma.user.create({ data: { nome: "Cadastro pendente navegador", email: "pending-browser@test.invalid", senha: fixtureHash, role: "student", status: "pending", cityId: city.id } });
    const firstAccess = await prisma.user.create({ data: { nome: "Primeiro acesso navegador", email: "first-browser@test.invalid", senha: fixtureHash, role: "admin", cityId: city.id, mustChangePassword: true } });
    for (const account of [pending, firstAccess]) {
      const context = await browser.newContext(); const page = await context.newPage(); page.on("pageerror", (error) => errors.push(error.message));
      await page.goto(`${frontendUrl}/login`); await page.getByRole("button", { name: account.role === "student" ? /^Aluno/ : /^Administrador/ }).click();
      await page.getByLabel(/mail/i).fill(account.email); await page.getByLabel("Senha", { exact: true }).fill(fixturePassword); await page.getByRole("button", { name: "Entrar", exact: true }).click();
      if (account.status === "pending") await page.getByText("Seu cadastro aguarda a aprovação do comprovante de matrícula.", { exact: true }).waitFor();
      else { await page.getByRole("heading", { name: "Defina sua senha", exact: true }).waitFor(); await page.screenshot({ path: path.join(screenshots, "primeiro-acesso.png"), fullPage: true }); }
      await context.close();
    }
    await require("./checkIntegrationBrowser.cjs")({ browser, frontendUrl, prisma, session, admin, driver, city, point, vehicle, screenshots, errors });
    assert.deepEqual(errors, [], "erros JavaScript nas telas de acesso e integração");
    console.log("PASS: navegador Edge real: telas administrativas, calendário, download Excel, QR visível e decodificado, perfil, matrícula, notificação única em tempo real e leitura entre abas, embarque manual com atualização imediata, mensagem de cadastro pendente e troca obrigatória no primeiro acesso; sem erros JavaScript.");
    console.log(`Capturas de validação: ${screenshots}`);
  } finally {
    if (browser) await browser.close();
    if (vite.exitCode === null) { const exited = new Promise((resolve) => vite.once("exit", resolve)); vite.kill(); await exited; }
  }
};
