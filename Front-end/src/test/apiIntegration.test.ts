// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import axios, { type AxiosResponse, type InternalAxiosRequestConfig } from "axios";
import { api } from "@/lib/api";
vi.mock("@/services/socket", () => ({ disconnectSocket: vi.fn(), refreshSocketToken: vi.fn() }));
const originalAdapter = api.defaults.adapter;
const response = (config: InternalAxiosRequestConfig): AxiosResponse => ({ config, status: 200, statusText: "OK", headers: {}, data: { ok: true } });
beforeEach(() => { localStorage.clear(); window.history.replaceState(null, "", "/login"); });
afterEach(() => { api.defaults.adapter = originalAdapter; vi.restoreAllMocks(); });

describe("integração HTTP e sessão", () => {
  it("senha incorreta não renova nem apaga uma sessão existente", async () => {
    localStorage.setItem("oestegou:accessToken", "old"); localStorage.setItem("oestegou:refreshToken", "session");
    const refresh = vi.spyOn(axios, "post");
    api.defaults.adapter = async (config) => { expect(config.headers.Authorization).toBeUndefined(); throw { config, response: { status: 401, data: { error: "Credenciais inválidas" } } }; };
    await expect(api.post("/auth/login", {})).rejects.toBeDefined(); expect(refresh).not.toHaveBeenCalled(); expect(localStorage.getItem("oestegou:accessToken")).toBe("old");
  });
  it("requisições simultâneas com JWT expirado compartilham uma única renovação", async () => {
    localStorage.setItem("oestegou:accessToken", "old"); localStorage.setItem("oestegou:refreshToken", "session");
    let finish!: (value: { data: { accessToken: string } }) => void;
    const refresh = vi.spyOn(axios, "post").mockImplementation(() => new Promise((resolve) => { finish = resolve; }));
    api.defaults.adapter = async (config) => { if (config.headers.Authorization === "Bearer old") throw { config, response: { status: 401 } }; return response(config); };
    const pending = Promise.all([api.get("/my-trips"), api.get("/notifications/my")]);
    for (let i = 0; i < 20 && !finish; i++) await new Promise((resolve) => setTimeout(resolve, 0));
    expect(refresh).toHaveBeenCalledTimes(1); finish({ data: { accessToken: "new" } });
    const results = await pending; expect(results.every((item) => item.status === 200)).toBe(true); expect(localStorage.getItem("oestegou:accessToken")).toBe("new");
  });
  it("falta de permissão para uma ação não encerra uma sessão válida", async () => {
    localStorage.setItem("oestegou:accessToken", "active");
    api.defaults.adapter = async (config) => { throw { config, response: { status: 403, data: { error: "Acesso exclusivo da administração" } } }; };
    await expect(api.get("/admin/users")).rejects.toBeDefined(); expect(localStorage.getItem("oestegou:accessToken")).toBe("active");
  });
  it("não envia o JWT a um endereço externo passado ao cliente da API", async () => {
    const adapter = vi.fn(); api.defaults.adapter = adapter; localStorage.setItem("oestegou:accessToken", "private");
    await expect(api.get("https://external.invalid/documents/1")).rejects.toThrow("Endereço externo"); expect(adapter).not.toHaveBeenCalled();
  });
  it("permite mais tempo para o envio de documentos em redes móveis", async () => {
    api.defaults.adapter = async (config) => { expect(config.timeout).toBe(120000); return response(config); };
    await api.post("/uploads", new FormData());
  });
  it.each([undefined, 429, 503])("preserva a sessão quando a renovação falha temporariamente (%s)", async (status) => {
    localStorage.setItem("oestegou:accessToken", "expired"); localStorage.setItem("oestegou:refreshToken", "session");
    vi.spyOn(axios, "post").mockRejectedValue(status ? { response: { status } } : new Error("network"));
    api.defaults.adapter = async (config) => { throw { config, response: { status: 401 } }; };
    await expect(api.get("/auth/me")).rejects.toBeDefined();
    expect(localStorage.getItem("oestegou:refreshToken")).toBe("session");
    expect(localStorage.getItem("oestegou:accessToken")).toBe("expired");
  });
});
