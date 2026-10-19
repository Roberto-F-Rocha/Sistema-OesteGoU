const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const path = require("node:path");

module.exports = async function checkIntegrationBrowser({ browser, frontendUrl, prisma, session, admin, driver, city, point, vehicle, screenshots, errors }) {
  const adminSession = await session(admin);
  try {
    const page = adminSession.page;
    await page.goto(`${frontendUrl}/admin/motoristas`);
    await page.getByRole("button", { name: `Documentos de ${driver.nome}`, exact: true }).click();
    await page.getByRole("heading", { name: `Documentos de ${driver.nome}`, exact: true }).waitFor();
    await page.getByLabel("Arquivo (até 8 MB)", { exact: true }).setInputFiles({ name: "cnh-integration.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4\n1 0 obj\n<<>>\nendobj\n%%EOF") });
    const uploaded = page.waitForResponse((response) => response.request().method() === "POST" && response.url().endsWith(`/admin/users/${driver.id}/documents`));
    await page.getByRole("button", { name: "Salvar documento do motorista", exact: true }).click(); assert.equal((await uploaded).status(), 201);
    await page.getByText("cnh-integration.pdf", { exact: true }).waitFor(); await page.screenshot({ path: path.join(screenshots, "admin-documentos-motorista.png"), fullPage: true });
    const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=", "base64");
    await prisma.userDocument.create({ data: { userId: driver.id, type: "general", status: "approved", fileName: "popup-integration.png", mimeType: "image/png", sizeBytes: png.length, fileData: png } });
    await page.goto(`${frontendUrl}/admin/documentos`);
    const row = page.getByRole("row").filter({ hasText: "popup-integration.png" }); await row.waitFor();
    const popupPromise = page.waitForEvent("popup"); await row.getByRole("button", { name: "Visualizar", exact: true }).click(); const popup = await popupPromise;
    await popup.waitForURL(/^blob:/); await popup.waitForFunction(() => { const image = document.querySelector("img"); return image?.complete && image.naturalWidth > 0; }); await popup.close();
  } finally { await adminSession.context.close(); }

  const school = await prisma.university.create({ data: { name: "Universidade navegador integração", cityId: city.id } });
  const goingSchedule = await prisma.schedule.create({ data: { time: "08:00", type: "ida" } });
  const returningSchedule = await prisma.schedule.create({ data: { time: "15:00", type: "volta", universityId: school.id } });
  const going = await prisma.transportRoute.create({ data: { name: "Ida comum navegador", cityId: city.id, driverId: driver.id, vehicleId: vehicle.id, scheduleId: goingSchedule.id, points: { create: { pickupPointId: point.id } } } });
  await prisma.transportRoute.create({ data: { name: "Volta universidade navegador", cityId: city.id, driverId: driver.id, vehicleId: vehicle.id, scheduleId: returningSchedule.id } });
  const learner = await prisma.user.create({ data: { nome: "Aluno grade navegador", email: "integration-weekly@test.invalid", senha: "unused", role: "student", cityId: city.id } });
  const learnerSession = await session(learner);
  try {
    const page = learnerSession.page;
    await page.goto(`${frontendUrl}/aluno/horarios`); await page.getByRole("button", { name: "Novo horário", exact: true }).click();
    await page.getByLabel("Universidade", { exact: true }).selectOption(String(school.id));
    await page.getByRole("button", { name: "Manhã", exact: true }).click();
    const route = page.getByLabel("Rota de ida", { exact: true }); if (await route.count()) await route.selectOption(String(going.id));
    const saved = page.waitForResponse((response) => response.request().method() === "POST" && response.url().endsWith("/reservations/roundtrip"));
    await page.getByRole("button", { name: "Salvar horário", exact: true }).click(); assert.equal((await saved).status(), 201);
    const plans = await prisma.reservation.findMany({ where: { userId: learner.id, status: "confirmed" } }); assert.equal(plans.length, 2); assert(plans.some((item) => item.routeId === going.id));
    await page.screenshot({ path: path.join(screenshots, "aluno-grade-integrada.png"), fullPage: true });
  } finally { await learnerSession.context.close(); }

  const context = await browser.newContext();
  try {
    await context.route("https://viacep.com.br/**", (route) => route.fulfill({ status: 503, headers: { "Access-Control-Allow-Origin": "*" }, body: "indisponivel no teste" }));
    const page = await context.newPage(); page.on("pageerror", (error) => errors.push(error.message));
    await page.goto(`${frontendUrl}/cadastro/aluno`);
    const password = crypto.randomBytes(24).toString("base64url");
    const cpf = Array.from({ length: 9 }, () => crypto.randomInt(0, 10));
    for (const length of [9, 10]) { const sum = cpf.reduce((total, digit, i) => total + digit * (length + 1 - i), 0); const next = 11 - sum % 11; cpf.push(next >= 10 ? 0 : next); }
    for (const [id, value] of Object.entries({ name: "Cadastro integração navegador", cpf: cpf.join(""), birthDate: "2000-01-01", email: "integration-register@test.invalid", phone: "84999990000", password })) await page.locator(`#${id}`).fill(value);
    const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=", "base64");
    await page.locator('input[type="file"]').nth(0).setInputFiles({ name: "photo.png", mimeType: "image/png", buffer: png });
    await page.getByRole("button", { name: "Continuar", exact: true }).click();
    await page.locator("#cep").fill("59000000");
    await page.getByText(/Consulta de CEP indisponível/).waitFor();
    await page.locator("#state").selectOption(city.state);
    for (const [id, value] of Object.entries({ city: city.name.toLowerCase(), street: "Rua de integração", number: "12", neighborhood: "Centro" })) await page.locator(`#${id}`).fill(value);
    await page.getByRole("button", { name: "Continuar", exact: true }).click();
    await page.locator("#institution").fill(school.name);
    await page.locator('input[type="file"]').nth(1).setInputFiles({ name: "proof.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4\n1 0 obj\n<<>>\nendobj\n%%EOF") });
    await page.getByRole("button", { name: "Continuar", exact: true }).click();
    try { await page.getByRole("heading", { name: "Apoio e envio", exact: true }).waitFor({ timeout: 5000 }); }
    catch (error) { console.error(JSON.stringify(await page.evaluate(() => ({ stage: document.querySelector("form [role=status]")?.textContent, invalidFields: [...document.querySelectorAll("form input:invalid,form select:invalid")].map((field) => field.id), alerts: [...document.querySelectorAll("form [role=alert]")].map((field) => field.textContent) })))); throw error; }
    const posted = page.waitForResponse((response) => response.request().method() === "POST" && response.url().endsWith("/auth/register"));
    await page.getByRole("button", { name: "Criar conta", exact: true }).click(); const response = await posted; assert.equal(response.status(), 201, await response.text());
    const registered = await prisma.user.findUnique({ where: { email: "integration-register@test.invalid" } }); assert.equal(registered.status, "pending"); assert.equal(registered.cityId, city.id, "município existente reconhecido sem duplicação por maiúsculas/minúsculas");
    await page.waitForURL(`${frontendUrl}/login`);
    await page.screenshot({ path: path.join(screenshots, "cadastro-sem-viacep.png"), fullPage: true });
  } finally { await context.close(); }
  console.log("PASS: navegador: administração atualiza CNH, aluno salva ida comum/volta de outra faixa horária e cadastro funciona com ViaCEP indisponível usando catálogo real.");
};
