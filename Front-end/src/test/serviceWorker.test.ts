import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { describe, expect, it, vi } from "vitest";

function worker(windows: unknown[] = []) {
  const listeners: Record<string, (event: unknown) => void> = {};
  const put = vi.fn(); const match = vi.fn().mockResolvedValue(undefined);
  const fetch = vi.fn().mockResolvedValue(new Response('{"boardedCount":1}', { headers: { "Content-Type": "application/json" } }));
  const caches = { match, open: vi.fn().mockResolvedValue({ put, addAll: vi.fn() }), keys: vi.fn().mockResolvedValue(["oestegou-cache-v1", "outro-aplicativo"]), delete: vi.fn().mockResolvedValue(true) };
  const showNotification = vi.fn().mockResolvedValue(undefined); const openWindow = vi.fn(); const skipWaiting = vi.fn();
  runInNewContext(readFileSync(new URL("../../public/sw.js", import.meta.url), "utf8"), { self: { registration: { showNotification }, location: { origin: "http://localhost:8080" }, addEventListener: (name: string, fn: (event: unknown) => void) => { listeners[name] = fn; }, skipWaiting, clients: { claim: vi.fn(), matchAll: vi.fn().mockResolvedValue(windows), openWindow } }, caches, fetch, URL, Response, Promise });
  return { listeners, put, match, fetch, caches, showNotification, openWindow, skipWaiting };
}

describe("cache offline e privacidade", () => {
  it.each(["http://127.0.0.1:45678/operations/runs?date=2026-10-18", "https://api.example.com/operations/runs"])("consulta API em qualquer servidor sem reutilizar dados salvos: %s", async (url) => {
    const state = worker(); let pending: Promise<Response> | undefined;
    state.listeners.fetch({ request: new Request(url, { headers: { Authorization: "Bearer fixture" } }), respondWith: (response: Promise<Response>) => { pending = response; } });
    expect(await (await pending!).json()).toEqual({ boardedCount: 1 }); expect(state.match).not.toHaveBeenCalled(); expect(state.put).not.toHaveBeenCalled(); expect(state.fetch.mock.calls[0][1]).toEqual({ cache: "no-store" });
  });
  it("não guarda dados autenticados mesmo na mesma origem", async () => {
    const state = worker(); let pending: Promise<Response> | undefined;
    state.listeners.fetch({ request: new Request("http://localhost:8080/students/me/profile", { headers: { Authorization: "Bearer fixture" } }), respondWith: (response: Promise<Response>) => { pending = response; } });
    await pending; expect(state.match).not.toHaveBeenCalled(); expect(state.put).not.toHaveBeenCalled();
  });
  it("limpa o cache antigo sem apagar caches de outro aplicativo", async () => {
    const state = worker(); let pending: Promise<unknown> | undefined;
    state.listeners.activate({ waitUntil: (promise: Promise<unknown>) => { pending = promise; } }); await pending;
    expect(state.caches.delete).toHaveBeenCalledWith("oestegou-cache-v1"); expect(state.caches.delete).not.toHaveBeenCalledWith("outro-aplicativo");
  });
  it("não coloca páginas dinâmicas e módulos de desenvolvimento no cache estático", () => {
    const state = worker(); const respondWith = vi.fn();
    state.listeners.fetch({ request: new Request("http://localhost:8080/src/pages/driver/DriverBoarding.tsx"), respondWith });
    expect(respondWith).not.toHaveBeenCalled(); expect(state.match).not.toHaveBeenCalled();
  });
  it("só ativa uma atualização após o comando explícito", async () => {
    const state = worker(); let pending: Promise<unknown>;
    state.listeners.install({ waitUntil: (promise: Promise<unknown>) => { pending = promise; } }); await pending!;
    expect(state.skipWaiting).not.toHaveBeenCalled();
    state.listeners.message({ data: { type: "SKIP_WAITING" } });
    expect(state.skipWaiting).toHaveBeenCalledTimes(1);
  });
  it("oferece uma página pública offline sem reutilizar cadastros ou viagens", async () => {
    const state = worker(); state.fetch.mockRejectedValue(new Error("offline"));
    state.match.mockResolvedValue(new Response("Tela pública sem dados pessoais"));
    let pending: Promise<Response>;
    state.listeners.fetch({ request: { method: "GET", mode: "navigate", url: "http://localhost:8080/aluno/perfil", headers: new Headers() }, respondWith: (value: Promise<Response>) => { pending = value; } });
    expect(await (await pending!).text()).toBe("Tela pública sem dados pessoais");
    expect(state.match).toHaveBeenCalledWith("/offline.html"); expect(state.put).not.toHaveBeenCalled();
  });
  it("não deixa um arquivo com dados particulares entrar pelo caminho de assets", () => {
    const state = worker(); const respondWith = vi.fn();
    state.listeners.fetch({ request: new Request("http://localhost:8080/assets/documento-particular.json"), respondWith });
    expect(respondWith).not.toHaveBeenCalled();
  });
});

describe("push e abertura do aviso", () => {
  it("exibe aviso mesmo se o provedor enviar push sem payload", async () => {
    const state = worker(); let pending: Promise<unknown>;
    state.listeners.push({ data: null, waitUntil: (promise: Promise<unknown>) => { pending = promise; } }); await pending!;
    expect(state.showNotification).toHaveBeenCalledWith("OesteGoU", expect.objectContaining({ body: "Você recebeu uma nova notificação." }));
  });
  it("usa identificador estável, informa a aba aberta e evita som duplicado", async () => {
    const postMessage = vi.fn(); const state = worker([{ focused: true, postMessage }]); let pending: Promise<unknown>;
    state.listeners.push({ data: { json: () => ({ title: "Atraso", body: "15 minutos", notificationId: 20, url: "/aluno" }) }, waitUntil: (promise: Promise<unknown>) => { pending = promise; } }); await pending!;
    expect(state.showNotification).toHaveBeenCalledWith("Atraso", expect.objectContaining({ tag: "notification-20", silent: true, data: { url: "http://localhost:8080/aluno" } }));
    expect(postMessage).toHaveBeenCalledWith({ type: "notification:push", notificationId: 20 });
  });
  it("aceita payload de texto e não redireciona a outro domínio", async () => {
    const state = worker(); let pending: Promise<unknown>;
    state.listeners.push({ data: { json: () => { throw new Error("texto"); }, text: () => "Aviso simples" }, waitUntil: (promise: Promise<unknown>) => { pending = promise; } }); await pending!;
    expect(state.showNotification).toHaveBeenCalledWith("OesteGoU", expect.objectContaining({ body: "Aviso simples" }));
    const close = vi.fn(); state.listeners.notificationclick({ notification: { close, data: { url: "https://outside.invalid/" } }, waitUntil: (promise: Promise<unknown>) => { pending = promise; } }); await pending!;
    expect(close).toHaveBeenCalled(); expect(state.openWindow).toHaveBeenCalledWith("http://localhost:8080/");
  });
  it("reaproveita a janela existente ao abrir notificação", async () => {
    const navigate = vi.fn().mockResolvedValue(undefined); const focus = vi.fn(); const state = worker([{ url: "http://localhost:8080/aluno", navigate, focus }]); let pending: Promise<unknown>;
    state.listeners.notificationclick({ notification: { close: vi.fn(), data: { url: "/aluno?date=2026-10-20" } }, waitUntil: (promise: Promise<unknown>) => { pending = promise; } }); await pending!;
    expect(navigate).toHaveBeenCalledWith("http://localhost:8080/aluno?date=2026-10-20"); expect(focus).toHaveBeenCalled(); expect(state.openWindow).not.toHaveBeenCalled();
  });
});
