const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
module.exports = async function ({ browser, root, base, api, sessions }) {
  const accounts = JSON.parse(fs.readFileSync(path.join(root, "Back-end/.seed-demo.local.json"), "utf8")).accounts;
  const cases = {
    student: [["/aluno/horarios", "Novo horário"], ["/aluno/perfil?aba=documentos", "Visualizar"]],
    driver: [["/motorista/frota", "Abrir chamado"]],
    admin: [["/admin/frota", "Novo transporte"], ["/admin/horarios", "Nova rota"], ["/admin/pontos", "Ponto de ida"], ["/admin/universidade", "Nova universidade"], ["/admin/motoristas", "Cadastrar motorista"], ["/admin/responsaveis", "Cadastrar responsável"], ["/admin", "Abrir notificações"]],
  };
  const results = [];
  async function audit(page, label) {
    await page.addScriptTag({ path: require.resolve("../../Front-end/node_modules/axe-core/axe.min.js") });
    const violations = await page.evaluate(async () => (await window.axe.run(document, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21aa", "best-practice"] } })).violations.map((violation) => ({ id: violation.id, nodes: violation.nodes.map((node) => ({ html: node.html, reason: node.failureSummary })) })));
    results.push({ label, violations }); console.log(JSON.stringify({ interaction: label, violations: violations.map((item) => `${item.id}:${item.nodes.length}`) }));
    fs.writeFileSync(path.join(root, ".cache/interface/interactions.json"), JSON.stringify(results, null, 2));
  }
  for (const [role, tests] of Object.entries(cases)) {
    const email = { student: "alunodemo@demo.com", driver: "motoristademo@demo.com", admin: "admindemo@demo.com" }[role];
    const account = accounts.find((item) => item.email === email);
    const response = await fetch(`${api}/auth/login`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, senha: account.password }) }); assert.equal(response.status, 200);
    const session = await response.json(); sessions.push(session);
    const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, reducedMotion: "reduce" });
    try {
      await context.addInitScript((token) => localStorage.setItem("oestegou:accessToken", token), session.accessToken);
      const page = await context.newPage();
      for (const [route, label] of tests) {
        await page.goto(base + route);
        const trigger = page.getByRole("button", { name: label, exact: true }).first();
        try { await trigger.click(); }
        catch (error) { await page.screenshot({ path: path.join(root, `.cache/interface/failure-${role}.png`), fullPage: true }); throw error; }
        const dialog = page.getByRole("dialog"); await dialog.waitFor();
        await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
        await audit(page, `${role}:${label}`);
        for (let i = 0; i < 12; i++) { await page.keyboard.press("Tab"); assert(await dialog.evaluate((element) => element.contains(document.activeElement)), "Foco deve permanecer no modal."); }
        await page.keyboard.press("Escape");
        try { await dialog.waitFor({ state: "hidden", timeout: 700 }); }
        catch { await page.keyboard.press("Escape"); try { await dialog.waitFor({ state: "hidden", timeout: 700 }); } catch { await dialog.getByRole("button", { name: /^Fechar/ }).first().press("Enter"); } }
        await dialog.waitFor({ state: "hidden" });
        await page.waitForFunction((element) => element === document.activeElement, await trigger.elementHandle(), { timeout: 2000 });
      }
      if (role === "admin") {
        await page.setViewportSize({ width: 390, height: 844 }); await page.goto(base + "/admin");
        await page.getByRole("button", { name: "Abrir menu de navegação", exact: true }).click(); await page.getByRole("dialog").waitFor(); await audit(page, "menu móvel"); await page.keyboard.press("Escape");
        await page.getByRole("button", { name: "Acessibilidade do aplicativo", exact: true }).click();
        await page.getByLabel("Tamanho do texto", { exact: true }).selectOption("larger"); await page.getByLabel("Mais contraste", { exact: true }).check(); await page.getByLabel("Reduzir animações", { exact: true }).check(); await page.keyboard.press("Escape");
        await page.reload(); await page.getByRole("heading", { level: 1 }).first().waitFor();
        assert.equal(await page.evaluate(() => getComputedStyle(document.documentElement).fontSize), "20px");
        assert(await page.evaluate(() => document.documentElement.classList.contains("contrast-more") && document.documentElement.classList.contains("reduce-motion")));
        await audit(page, "preferências ampliadas no celular");
      }
    } finally { await context.close(); }
  }
  await require("./checkInformationLayout.cjs")({ browser, root, base, api, sessions, audit });
  const publicContext = await browser.newContext();
  try {
    const page = await publicContext.newPage();
    await page.goto(base + "/cadastro/aluno");
    for (const [id, value] of Object.entries({ name: "Pessoa de teste", cpf: "12345678909", birthDate: "2000-01-01", email: "layout@example.invalid", phone: "84999990000", password: "local-fixture-not-submitted" })) await page.locator(`#${id}`).fill(value);
    await page.locator('input[type="file"]').first().setInputFiles({ name: "fixture.png", mimeType: "image/png", buffer: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=", "base64") });
    await page.getByRole("button", { name: "Continuar", exact: true }).click();
    await page.locator("#city").fill("Riacho da Cruz");
    await page.getByRole("option", { name: /Riacho da Cruz/ }).waitFor();
    await page.locator("#city").press("ArrowDown"); await page.locator("#city").press("Enter");
    assert.equal(await page.locator("#state").inputValue(), "RN");
    await page.waitForFunction(() => document.getElementById("cep").value === "59820-000", { timeout: 15000 });
    await page.locator("#cep").fill("01001000");
    await page.waitForFunction(() => document.getElementById("state").value === "SP", { timeout: 15000 });
    assert.equal(await page.locator("#city").inputValue(), "São Paulo"); assert.equal(await page.locator("#street").inputValue(), "Praça da Sé");
    await audit(page, "endereço real por cidade e por CEP");
  } finally { await publicContext.close(); }
  fs.writeFileSync(path.join(root, ".cache/interface/interactions.json"), JSON.stringify(results, null, 2));
  assert(!results.some((result) => result.violations.length), "Há problemas de acessibilidade nas interações.");
  return results.length;
};
