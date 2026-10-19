const fs = require("node:fs");
const path = require("node:path");
const http = require("node:http");
const assert = require("node:assert/strict");
const { chromium } = require("../../Front-end/node_modules/playwright-core");
const root = path.resolve(__dirname, "../..");
const dist = path.join(root, "Front-end/dist");
const output = path.join(root, ".cache/pwa");
const mime = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".png": "image/png", ".webmanifest": "application/manifest+json", ".svg": "image/svg+xml", ".ico": "image/png" };

async function main() {
  assert(fs.existsSync(path.join(dist, "sw.js")), "Execute o build do frontend antes da verificação do app.");
  const originalWorker = fs.readFileSync(path.join(dist, "sw.js"), "utf8");
  assert(!originalWorker.includes('"__BUILD_VERSION__"'), "O worker de produção deve estar versionado.");
  let updated = false;
  const server = http.createServer((request, response) => {
    const pathname = decodeURIComponent(new URL(request.url, "http://localhost").pathname);
    let file = path.resolve(dist, "." + pathname);
    if (!file.startsWith(dist + path.sep) && file !== dist) { response.writeHead(403); response.end(); return; }
    if (!path.extname(file) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(dist, "index.html");
    response.setHeader("Content-Type", mime[path.extname(file)] || "application/octet-stream");
    response.setHeader("Cache-Control", "no-store");
    if (pathname === "/sw.js") response.end(updated ? originalWorker.replace(/const BUILD_VERSION = "[^"]+"/, 'const BUILD_VERSION = "pwa-test-update"') : originalWorker);
    else fs.createReadStream(file).pipe(response);
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  const executablePath = ["C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", "C:/Program Files/Microsoft/Edge/Application/msedge.exe"].find(fs.existsSync);
  const checks = []; const errors = [];
  fs.mkdirSync(output, { recursive: true });
  async function record(name, action) { await action(); checks.push(name); console.log("OK: " + name); }
  const context = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(output, "browser-")), { executablePath, headless: true, viewport: { width: 390, height: 844 }, colorScheme: "light", reducedMotion: "reduce" });
  const page = await context.newPage(); page.on("pageerror", (error) => errors.push(error.message));
  try {
    await page.goto(base + "/login"); await page.getByRole("heading", { level: 1 }).waitFor();
    await page.evaluate(() => navigator.serviceWorker.ready);
    await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller));
    await record("Manifesto e ícones instaláveis", async () => {
      const cdp = await context.newCDPSession(page);
      const manifest = await cdp.send("Page.getAppManifest"); assert.equal(manifest.errors.length, 0);
      const parsed = JSON.parse(manifest.data); assert.equal(parsed.display, "standalone"); assert.equal(parsed.start_url, "/app"); assert.equal(parsed.orientation, "any");
      for (const size of [192, 512]) {
        const icon = parsed.icons.find((item) => item.sizes === `${size}x${size}` && item.purpose === "any"); assert(icon);
        const bytes = Buffer.from(await (await fetch(base + icon.src)).arrayBuffer()); assert.equal(bytes.readUInt32BE(16), size); assert.equal(bytes.readUInt32BE(20), size);
      }
      const installability = await cdp.send("Page.getInstallabilityErrors");
      assert.deepEqual(installability.installabilityErrors, []);
      assert.equal(await page.locator('link[rel="apple-touch-icon"]').count(), 1);
    });
    await record("Instalação por ação explícita e instruções acessíveis", async () => {
      await page.evaluate(() => {
        const event = new Event("beforeinstallprompt", { cancelable: true });
        Object.assign(event, { prompt: async () => {}, userChoice: Promise.resolve({ outcome: "dismissed" }) }); window.dispatchEvent(event);
      });
      await page.getByRole("button", { name: "Instalar aplicativo", exact: true }).click();
      await page.getByRole("button", { name: "Instalar OesteGoU", exact: true }).click();
      await page.getByRole("status").filter({ hasText: "Você pode instalar" }).waitFor();
      await page.addScriptTag({ path: require.resolve("../../Front-end/node_modules/axe-core/axe.min.js") });
      const violations = await page.evaluate(async () => (await window.axe.run(document, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21aa"] } })).violations);
      assert.deepEqual(violations.map((item) => item.id), []);
      await page.getByRole("button", { name: "Fechar janela", exact: true }).click();
    });
    await record("Temas claro, escuro e padrão acompanham a preferência e persistem", async () => {
      await page.getByRole("button", { name: "Acessibilidade do aplicativo", exact: true }).click();
      await page.getByLabel("Modo de cores", { exact: true }).selectOption("dark");
      await page.waitForFunction(() => document.documentElement.classList.contains("dark"));
      await page.reload(); await page.getByRole("heading", { level: 1 }).waitFor();
      assert(await page.locator("html").evaluate((html) => html.classList.contains("dark")));
      await page.getByRole("button", { name: "Acessibilidade do aplicativo", exact: true }).click();
      await page.getByLabel("Modo de cores", { exact: true }).selectOption("light");
      await page.emulateMedia({ colorScheme: "dark" });
      assert.equal(await page.locator("html").evaluate((html) => html.classList.contains("dark")), false);
      await page.getByLabel("Modo de cores", { exact: true }).selectOption("system");
      await page.waitForFunction(() => document.documentElement.classList.contains("dark"));
      await page.emulateMedia({ colorScheme: "light" });
      await page.waitForFunction(() => !document.documentElement.classList.contains("dark"));
      await page.keyboard.press("Escape");
    });
    await record("Atualização aguarda confirmação e preserva campos abertos", async () => {
      const email = page.getByLabel("Email", { exact: true });
      // Login starts with role selection; choose student without submitting credentials.
      if (!await email.count()) await page.getByRole("button", { name: /Aluno/ }).click();
      await email.fill("rascunho@example.invalid");
      updated = true;
      await page.evaluate(async () => (await navigator.serviceWorker.ready).update());
      await page.getByRole("button", { name: "Atualizar aplicativo", exact: true }).waitFor();
      assert.equal(await email.inputValue(), "rascunho@example.invalid");
      await page.getByRole("button", { name: "Atualizar aplicativo", exact: true }).click();
      await page.getByRole("button", { name: "Atualizar e reabrir", exact: true }).click();
      await page.waitForFunction(async () => (await caches.keys()).includes("oestegou-static-pwa-test-update"));
      await page.getByRole("button", { name: /^Aluno/ }).waitFor();
    });
    await record("Abertura sem internet e retorno à conexão preservam o endereço e os temas", async () => {
      await page.evaluate(() => localStorage.setItem("oestegou:appearance", JSON.stringify({ theme: "dark" })));
      await context.setOffline(true);
      await page.goto(base + "/app/notificacoes");
      await page.getByRole("heading", { name: "Vamos nos reconectar?" }).waitFor();
      assert(await page.locator("html").evaluate((html) => html.classList.contains("dark")));
      assert.equal(new URL(page.url()).pathname, "/app/notificacoes");
      await page.screenshot({ path: path.join(output, "offline-dark.png") });
      await page.evaluate(() => { window.__onlineEvents = 0; window.addEventListener("online", () => { window.__onlineEvents++; }); });
      await context.setOffline(false);
      try { await page.waitForFunction(() => location.pathname === "/login"); }
      catch (error) { console.log(JSON.stringify(await page.evaluate(() => ({ pathname: location.pathname, online: navigator.onLine, onlineEvents: window.__onlineEvents, heading: document.querySelector("h1")?.textContent, status: document.querySelector('[role="status"]')?.textContent })))); throw error; }
      await page.getByRole("heading", { level: 1 }).waitFor();
    });
    await record("Falha temporária do servidor mantém a sessão sem abrir dados privados", async () => {
      await context.route("**/auth/me", (route) => route.fulfill({ status: 503, contentType: "application/json", body: '{"error":"temporarily unavailable"}' }));
      await page.evaluate(() => { localStorage.setItem("oestegou:accessToken", "fixture-expired"); localStorage.setItem("oestegou:refreshToken", "fixture-session"); });
      await page.goto(base + "/app");
      await page.getByRole("heading", { name: "Não foi possível conectar", exact: true }).waitFor();
      assert.equal(await page.evaluate(() => localStorage.getItem("oestegou:refreshToken")), "fixture-session");
      await context.setOffline(true); await page.reload(); await page.getByRole("heading", { name: "Vamos nos reconectar?" }).waitFor();
      assert.equal(await page.evaluate(() => localStorage.getItem("oestegou:accessToken")), "fixture-expired");
      await context.setOffline(false); await page.getByRole("heading", { name: "Não foi possível conectar", exact: true }).waitFor();
    });
    await record("Caches contêm somente a interface pública e seus arquivos", async () => {
      const urls = await page.evaluate(async () => {
        const urls = []; for (const name of await caches.keys()) for (const request of await (await caches.open(name)).keys()) urls.push(request.url);
        return urls;
      });
      assert(urls.length > 10);
      assert(urls.every((url) => { const item = new URL(url); return item.origin === base && (item.pathname === "/" || item.pathname === "/offline.html" || item.pathname === "/appearance.js" || item.pathname === "/manifest.webmanifest" || item.pathname.startsWith("/icons/") || item.pathname.startsWith("/assets/")); }));
      assert.deepEqual(errors, []);
    });
    fs.writeFileSync(path.join(output, "result.json"), JSON.stringify({ checks, errors }, null, 2));
    console.log(JSON.stringify({ checks: checks.length, pageErrors: errors.length }));
  } finally { await context.close(); await new Promise((resolve) => server.close(resolve)); }
}
main().catch((error) => { console.error("Falha na verificação do app: " + String(error.message).slice(0, 1800)); process.exitCode = 1; });
