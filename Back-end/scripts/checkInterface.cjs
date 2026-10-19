const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const { chromium } = require("../../Front-end/node_modules/playwright-core");
const root = path.resolve(__dirname, "../..");
const base = process.env.INTERFACE_URL || "http://localhost:8080";
const api = process.env.INTERFACE_API_URL || "http://localhost:3001";
const routes = {
  public: ["/", "/login", "/cadastro/aluno", "/recuperar-acesso", "/redefinir-senha", "/pagina-inexistente"],
  student: ["/aluno", "/aluno/horarios", "/aluno/notificacoes", "/aluno/perfil", "/aluno/perfil?aba=documentos", "/aluno/perfil?aba=acessibilidade", "/aluno/perfil?aba=matricula", "/aluno/perfil?aba=senha"],
  driver: ["/motorista", "/motorista/embarque", "/motorista/alunos", "/motorista/frota", "/motorista/notificacoes", "/motorista/documentos"],
  admin: ["/admin", "/admin/operacao", "/admin/matriculas", "/admin/solicitacoes", "/admin/relatorios", "/admin/auditoria", "/admin/analytics", "/admin/parcerias", "/admin/alunos", "/admin/lotacao", "/admin/motoristas", "/admin/responsaveis", "/admin/frota", "/admin/manutencao", "/admin/horarios", "/admin/universidade", "/admin/pontos", "/admin/documentos", "/admin/notificacoes", "/admin/push"],
};
async function main() {
  const theme = process.env.INTERFACE_THEME === "dark" ? "dark" : "light";
  const output = path.join(root, theme === "dark" ? ".cache/interface-dark" : ".cache/interface"); fs.mkdirSync(output, { recursive: true });
  const executablePath = ["C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", "C:/Program Files/Microsoft/Edge/Application/msedge.exe"].find(fs.existsSync);
  const browser = await chromium.launch({ executablePath, headless: true });
  const sessions = []; const results = []; const errors = [];
  try {
    const accounts = JSON.parse(fs.readFileSync(path.join(root, "Back-end/.seed-demo.local.json"), "utf8")).accounts;
    for (const [role, paths] of process.argv.includes("--interactions-only") ? [] : Object.entries(routes)) {
      // Worker lifecycle/offline behavior is exercised separately by checkPwa.
      const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, reducedMotion: "reduce", colorScheme: theme, serviceWorkers: "block" });
      await context.addInitScript((value) => localStorage.setItem("oestegou:appearance", JSON.stringify({ theme: value })), theme);
      if (role !== "public") {
        const email = { student: "alunodemo@demo.com", driver: "motoristademo@demo.com", admin: "admindemo@demo.com" }[role];
        const account = accounts.find((item) => item.email === email); assert(account, "Execute o seed demo local antes da verificação visual.");
        const response = await fetch(`${api}/auth/login`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, senha: account.password }) });
        assert.equal(response.status, 200); const session = await response.json(); sessions.push(session);
        await context.addInitScript((token) => localStorage.setItem("oestegou:accessToken", token), session.accessToken);
      }
      const page = await context.newPage(); page.on("pageerror", (error) => errors.push({ role, error: error.message }));
      const pending = new Set();
      page.on("request", (request) => {
        // Inbox polling is independent of page readiness (covered by notification E2E).
        const pathname = new URL(request.url()).pathname;
        if (request.url().startsWith(api) && !pathname.includes("/socket.io/") && pathname !== "/notifications/my" && !["websocket", "eventsource"].includes(request.resourceType()) && request.method() !== "OPTIONS") pending.add(request);
      });
      page.on("requestfinished", (request) => pending.delete(request)); page.on("requestfailed", (request) => pending.delete(request));
      for (const route of paths) {
        pending.clear();
        await page.setViewportSize({ width: 1440, height: 1000 });
        await page.goto(base + route); await page.getByRole("heading", { level: 1 }).first().waitFor();
        await page.waitForTimeout(250);
        let idleSince = Date.now();
        const deadline = Date.now() + 20000;
        while (Date.now() < deadline && Date.now() - idleSince < 250) { if (pending.size) idleSince = Date.now(); await page.waitForTimeout(50); }
        assert.equal(pending.size, 0, `Consultas pendentes em ${role} ${route}: ${[...pending].map((request) => new URL(request.url()).pathname).join(", ")}`);
        await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
        await page.addScriptTag({ path: require.resolve("../../Front-end/node_modules/axe-core/axe.min.js") });
        const violations = await page.evaluate(async () => (await window.axe.run(document, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21aa", "best-practice"] } })).violations.map((violation) => ({ id: violation.id, impact: violation.impact, description: violation.description, nodes: violation.nodes.map((node) => ({ target: node.target, html: node.html, reason: node.failureSummary })) })));
        await page.setViewportSize({ width: 390, height: 844 });
        await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
        results.push({ role, route, violations, mobileOverflow: overflow });
        if (["/", "/login", "/cadastro/aluno", "/admin", "/admin/alunos", "/motorista", "/aluno/perfil"].includes(route)) {
          const filename = `${role}-${route.replace(/[^a-z0-9]/g, "-") || "home"}`;
          await page.screenshot({ path: path.join(output, `${filename}-mobile.png`), fullPage: true });
          await page.setViewportSize({ width: 1440, height: 1000 });
          await page.screenshot({ path: path.join(output, `${filename}-desktop.png`), fullPage: true });
        }
        console.log(JSON.stringify({ role, route, violations: violations.map((item) => `${item.id}:${item.nodes.length}`), mobileOverflow: overflow }));
      }
      if (role !== "public") {
        const prefix = { student: "/aluno", driver: "/motorista", admin: "/admin" }[role];
        for (const suffix of ["", "/notificacoes"]) {
          await page.goto(base + "/app" + suffix);
          await page.waitForURL(base + prefix + suffix);
        }
      }
      await context.close();
    }
    fs.writeFileSync(path.join(output, "audit.json"), JSON.stringify({ results, errors }, null, 2));
    console.log(JSON.stringify({ pages: results.length, violations: results.reduce((total, result) => total + result.violations.length, 0), mobileOverflow: results.filter((result) => result.mobileOverflow).length, pageErrors: errors.length }));
    if (results.some((result) => result.violations.length || result.mobileOverflow) || errors.length) process.exitCode = 1;
    if (process.argv.includes("--interactions-only") || process.argv.includes("--interactions")) await require("./checkInterfaceInteractions.cjs")({ browser, root, base, api, sessions });
  } finally {
    await browser.close();
    for (const session of sessions) await fetch(`${api}/auth/logout`, { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${session.accessToken}` }, body: JSON.stringify({ refreshToken: session.refreshToken }) }).catch(() => undefined);
  }
}
main().catch((error) => { console.error("Não foi possível concluir a verificação visual local."); console.error(String(error.message).slice(0, 1800)); console.error(String(error.stack || "").split("\n").filter((line) => line.includes(".cjs:")).join("\n")); process.exitCode = 1; });
