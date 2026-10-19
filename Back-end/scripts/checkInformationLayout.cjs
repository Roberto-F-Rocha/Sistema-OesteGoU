const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");

module.exports = async function ({ browser, root, base, api, sessions, audit }) {
  const accounts = JSON.parse(fs.readFileSync(path.join(root, "Back-end/.seed-demo.local.json"), "utf8")).accounts;
  async function open(email) {
    const account = accounts.find((item) => item.email === email);
    const response = await fetch(`${api}/auth/login`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, senha: account.password }) });
    assert.equal(response.status, 200); const session = await response.json(); sessions.push(session);
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: "reduce", serviceWorkers: "block" });
    await context.addInitScript((token) => localStorage.setItem("oestegou:accessToken", token), session.accessToken);
    return { context, page: await context.newPage(), session };
  }
  const student = await open("alunodemo@demo.com");
  try {
    const { page, session } = student;
    const before = await (await fetch(`${api}/students/me/accessibility`, { headers: { Authorization: `Bearer ${session.accessToken}` } })).json();
    await page.goto(base + "/aluno/perfil?aba=acessibilidade");
    await page.getByRole("button", { name: /^(Editar|Configurar) apoio no transporte$/ }).click();
    await page.getByRole("button", { name: "Informar apoio ou prioridade", exact: true }).click();
    await page.getByLabel("Pessoa com deficiência (PCD)", { exact: true }).check();
    const suggestion = page.getByRole("button", { name: "Comunicação por escrito", exact: true });
    if (await suggestion.getAttribute("aria-pressed") !== "true") await suggestion.click();
    assert((await page.getByLabel("Orientações para a equipe (opcional)", { exact: true }).inputValue()).includes("Comunicação por escrito."));
    assert.equal(await page.getByLabel("Modo de cores", { exact: true }).count(), 0);
    await audit(page, "apoio no transporte: opções, orientações e prioridade");
    await page.screenshot({ path: path.join(root, ".cache/interface/transport-support-mobile.png"), fullPage: true });
    await page.getByRole("button", { name: "Cancelar", exact: true }).click();
    const after = await (await fetch(`${api}/students/me/accessibility`, { headers: { Authorization: `Bearer ${session.accessToken}` } })).json(); assert.deepEqual(after, before);
    await page.getByRole("button", { name: "Acessibilidade do aplicativo", exact: true }).click();
    await page.getByLabel("Modo de cores", { exact: true }).selectOption("dark");
    await page.getByLabel("Tamanho do texto", { exact: true }).selectOption("larger");
    await page.keyboard.press("Escape"); await audit(page, "apoio no transporte: tema escuro e texto ampliado");
    await page.getByRole("tab", { name: "Dados pessoais", exact: true }).click();
    const field = page.getByLabel("Nome", { exact: true }); assert.equal(await field.isVisible(), false);
    await page.locator("summary").filter({ hasText: "Editar dados e endereço" }).click();
    await field.fill("Rascunho não enviado");
    await page.getByRole("tab", { name: "Documentos", exact: true }).click(); await page.getByRole("tab", { name: "Dados pessoais", exact: true }).click();
    assert.equal(await field.inputValue(), "Rascunho não enviado");
    await audit(page, "meu cadastro: detalhes sob demanda e rascunho preservado");
  } finally { await student.context.close(); }
  const admin = await open("admindemo@demo.com");
  try {
    const { context, page } = admin;
    await context.route("**/admin/users?role=student", (route) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(Array.from({ length: 27 }, (_, index) => ({ id: 90000 + index, nome: `Aluno paginação ${index + 1}`, email: `layout-${index}@example.invalid`, role: "student", status: "active", cityId: 116, institution: "Instituição de teste", city: { name: "Riacho da Cruz", state: "RN" }, accessibilityCategories: [] }))) }));
    await page.goto(base + "/admin/alunos");
    await page.getByText("Aluno paginação 1", { exact: true }).waitFor();
    assert.equal(await page.getByText("Aluno paginação 11", { exact: true }).count(), 0);
    const paginationBounds = await page.getByRole("button", { name: "Página 3", exact: true }).boundingBox();
    assert(paginationBounds && paginationBounds.x >= 0 && paginationBounds.x + paginationBounds.width <= 390, "A paginação deve estar visível no celular sem rolar a tabela na horizontal.");
    await page.getByRole("button", { name: "Página 3", exact: true }).click(); await page.getByText("Aluno paginação 27", { exact: true }).waitFor();
    await audit(page, "lista administrativa: paginação real na interface");
    await page.getByRole("main").getByRole("textbox").first().fill("Aluno paginação 2");
    await page.getByText("Aluno paginação 2", { exact: true }).waitFor();
    assert.equal(await page.getByRole("navigation", { name: "Paginação: Alunos", exact: true }).count(), 0);
    await audit(page, "lista administrativa: busca retorna à primeira página");
  } finally { await admin.context.close(); }
};
