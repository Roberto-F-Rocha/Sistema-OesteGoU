// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { act, fireEvent, render, screen, waitFor, cleanup } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter } from "react-router-dom";
import { NotificationProvider, useNotifications } from "@/contexts/NotificationContext";
import { notificationLink } from "@/lib/notificationLink";

const mocks = vi.hoisted(() => ({ listeners: new Map<string, Set<(data?: unknown) => void>>(), get: vi.fn(), patch: vi.fn(), toast: vi.fn(), user: { id: 1, role: "student", mustChangePassword: false } }));
vi.mock("@/lib/api", () => ({ api: { get: mocks.get, patch: mocks.patch } }));
vi.mock("sonner", () => ({ toast: Object.assign(mocks.toast, { error: vi.fn() }) }));
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ isAuthenticated: true, user: mocks.user }) }));
vi.mock("@/services/socket", () => ({ socket: {
  on: (event: string, fn: (data?: unknown) => void) => { if (!mocks.listeners.has(event)) mocks.listeners.set(event, new Set()); mocks.listeners.get(event)!.add(fn); },
  off: (event: string, fn: (data?: unknown) => void) => { mocks.listeners.get(event)?.delete(fn); },
} }));
function emit(event: string, data?: unknown) { act(() => { mocks.listeners.get(event)?.forEach((fn) => fn(data)); }); }
function Harness() {
  const context = useNotifications();
  return <><span data-testid="count">{context.unreadCount}</span><span data-testid="rows">{context.notifications.length}</span>
    <span data-testid="error">{context.error}</span><span data-testid="read">{String(Boolean(context.notifications[0]?.readAt))}</span>
    <button onClick={() => void context.markAsRead(2)}>Ler</button><button onClick={() => void context.refreshNotifications()}>Atualizar</button></>;
}
function mount() { return render(<MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}><NotificationProvider><Harness /></NotificationProvider></MemoryRouter>); }
const notice = { id: 2, title: "Transporte suspenso", message: "Aviso por data", readAt: null, link: "/aluno?date=2026-10-20" };
beforeEach(() => {
  mocks.listeners.clear(); mocks.get.mockReset().mockResolvedValue({ data: { notifications: [], unreadCount: 0, nextCursor: null } }); mocks.patch.mockReset(); mocks.toast.mockClear();
  localStorage.clear(); vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => undefined);
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe("recebimento e leitura das notificações", () => {
  it("recebe o mesmo aviso repetido sem duplicar a caixa, o contador ou o toast", async () => {
    mount(); await waitFor(() => expect(mocks.get).toHaveBeenCalled()); await act(async () => {});
    emit("notification:new", notice); emit("notification:new", notice);
    expect(screen.getByTestId("count")).toHaveTextContent("1"); expect(screen.getByTestId("rows")).toHaveTextContent("1"); expect(mocks.toast).toHaveBeenCalledTimes(1);
  });
  it("ignora evento já recuperado do histórico e sincroniza leitura de outra aba", async () => {
    mocks.get.mockResolvedValue({ data: { notifications: [notice], unreadCount: 1 } }); mount();
    await waitFor(() => expect(screen.getByTestId("rows")).toHaveTextContent("1"));
    emit("notification:new", notice); expect(screen.getByTestId("count")).toHaveTextContent("1"); expect(mocks.toast).not.toHaveBeenCalled();
    mocks.get.mockResolvedValue({ data: { notifications: [{ ...notice, readAt: "2026-10-18T15:00:00Z" }], unreadCount: 0 } });
    emit("notification:read", { id: 2, readAt: "2026-10-18T15:00:00Z" });
    await waitFor(() => expect(screen.getByTestId("read")).toHaveTextContent("true")); expect(screen.getByTestId("count")).toHaveTextContent("0");
  });
  it("descarta resposta antiga quando chega aviso durante uma atualização", async () => {
    mount(); await act(async () => {});
    let finish!: (value: unknown) => void; mocks.get.mockImplementationOnce(() => new Promise((resolve) => { finish = resolve; }));
    fireEvent.click(screen.getByText("Atualizar")); emit("notification:new", notice);
    await act(async () => { finish({ data: { notifications: [], unreadCount: 0 } }); });
    expect(screen.getByTestId("count")).toHaveTextContent("1"); expect(screen.getByTestId("rows")).toHaveTextContent("1");
  });
  it("recupera avisos perdidos ao reconectar e informa erros sem apagar a caixa", async () => {
    mount(); await act(async () => {});
    mocks.get.mockRejectedValueOnce(new Error("offline")); emit("connect");
    await waitFor(() => expect(screen.getByTestId("error").textContent).toContain("atualizar"));
    mocks.get.mockResolvedValue({ data: { notifications: [notice], unreadCount: 1 } }); emit("connect");
    await waitFor(() => expect(screen.getByTestId("rows")).toHaveTextContent("1")); expect(screen.getByTestId("error")).toHaveTextContent("");
  });
  it("não permite que um link de aviso abra site externo", () => {
    expect(notificationLink("https://example.com", "admin")).toBe("/admin/notificacoes");
    expect(notificationLink("//example.com", "driver")).toBe("/motorista/notificacoes");
    expect(notificationLink("/driver/routes", "driver")).toBe("/motorista");
    expect(notificationLink("/aluno?date=2026-10-20", "student")).toBe("/aluno?date=2026-10-20");
  });
});
