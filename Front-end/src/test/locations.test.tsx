// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import AddressFields from "@/components/AddressFields";
import { type AddressData } from "@/lib/locations";
vi.mock("@/lib/api", () => ({ api: { get: vi.fn(async (_url, { params }) => ({ data: [{ name: "Riacho da Cruz", state: "RN" }, { name: "Natal", state: "RN" }].filter((city) => city.name.toLowerCase().includes(params.q.toLowerCase())) })) } }));
const empty: AddressData = { city: "", state: "", cep: "", street: "", number: "", neighborhood: "" };
const response = (data: unknown) => Promise.resolve({ ok: true, json: async () => data } as Response);
function Harness({ initial = empty, lockCity = false }: { initial?: AddressData; lockCity?: boolean }) { const [value, setValue] = useState(initial); return <form><AddressFields value={value} onChange={setValue} lockCity={lockCity} /></form>; }
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.clearAllMocks(); });
const field = (id: string) => document.getElementById(id) as HTMLInputElement;

describe("endereço dinâmico", () => {
  it("filtra cidades e seleciona por teclado, preenchendo a UF e um CEP geral confirmado", async () => {
    vi.stubGlobal("fetch", vi.fn((url: string) => response(decodeURIComponent(url).includes("/Riacho da Cruz/Riacho da Cruz/") ? [{ cep: "59820-000", logradouro: "", bairro: "", localidade: "Riacho da Cruz", uf: "RN" }] : [])));
    render(<Harness />);
    fireEvent.change(field("city"), { target: { value: "Riach" } });
    await screen.findByRole("option", { name: /Riacho da Cruz/ });
    fireEvent.keyDown(field("city"), { key: "ArrowDown" }); fireEvent.keyDown(field("city"), { key: "Enter" });
    expect(field("city")).toHaveValue("Riacho da Cruz"); expect(field("state")).toHaveValue("RN");
    await waitFor(() => expect(field("cep")).toHaveValue("59820-000"), { timeout: 3000 });
    fireEvent.change(field("street"), { target: { value: "Rua de teste" } });
    expect(field("cep")).toHaveValue("59820-000");
  });
  it("não escolhe CEP arbitrário em cidade com vários CEPs; a rua preenche CEP e bairro", async () => {
    const address = { cep: "59010-123", logradouro: "Rua das Flores", bairro: "Petrópolis", localidade: "Natal", uf: "RN" };
    vi.stubGlobal("fetch", vi.fn((url: string) => response(decodeURIComponent(url).includes("/Flores/") ? [address] : [])));
    render(<Harness initial={{ ...empty, city: "Natal", state: "RN", number: "78" }} />);
    await new Promise((resolve) => setTimeout(resolve, 550)); expect(field("cep")).toHaveValue("");
    fireEvent.change(field("street"), { target: { value: "Flores" } });
    const option = await screen.findByRole("option", { name: /Rua das Flores/ }, { timeout: 3000 }); fireEvent.click(option);
    expect(field("cep")).toHaveValue("59010-123"); expect(field("neighborhood")).toHaveValue("Petrópolis"); expect(field("number")).toHaveValue("78");
  });
  it("ignora a resposta atrasada de um CEP anterior", async () => {
    let finishFirst: ((value: Response) => void) | undefined;
    vi.stubGlobal("fetch", vi.fn((url: string) => url.includes("11111111") ? new Promise<Response>((resolve) => { finishFirst = resolve; }) : response(url.includes("22222222") ? { cep: "22222-222", logradouro: "Rua atual", bairro: "Bairro atual", localidade: "Cidade atual", uf: "RN" } : [])));
    render(<Harness initial={{ ...empty, number: "42" }} />);
    fireEvent.change(field("cep"), { target: { value: "11111111" } }); await waitFor(() => expect(finishFirst).toBeDefined());
    fireEvent.change(field("cep"), { target: { value: "22222222" } }); await waitFor(() => expect(field("city")).toHaveValue("Cidade atual"), { timeout: 3000 });
    finishFirst!({ ok: true, json: async () => ({ cep: "11111-111", localidade: "Cidade antiga", uf: "SP", logradouro: "Rua antiga", bairro: "Antigo" }) } as Response);
    await waitFor(() => expect(field("city")).toHaveValue("Cidade atual")); expect(field("number")).toHaveValue("42");
  });
  it("mantém os campos editáveis quando a consulta externa falha", async () => {
    vi.stubGlobal("fetch", vi.fn(() => Promise.reject(new Error("offline"))));
    render(<Harness />); fireEvent.change(field("cep"), { target: { value: "33333333" } });
    await screen.findByText(/Consulta de CEP indisponível/, {}, { timeout: 3000 });
    fireEvent.change(field("state"), { target: { value: "RN" } });
    fireEvent.change(field("city"), { target: { value: "Cidade preenchida manualmente" } });
    fireEvent.change(field("street"), { target: { value: "Rua manual" } }); fireEvent.change(field("neighborhood"), { target: { value: "Centro" } });
    expect(field("street")).toHaveValue("Rua manual"); expect(field("neighborhood")).toHaveValue("Centro"); expect(field("cep")).toHaveValue("33333-333");
  });
  it("o CEP não altera o município protegido do cadastro do aluno", async () => {
    vi.stubGlobal("fetch", vi.fn((url: string) => response(url.includes("44444444") ? { cep: "44444-444", localidade: "São Paulo", uf: "SP", logradouro: "Praça da Sé", bairro: "Sé" } : [])));
    render(<Harness lockCity initial={{ ...empty, city: "Mossoró", state: "RN", street: "Rua original" }} />);
    fireEvent.change(field("cep"), { target: { value: "44444444" } }); await screen.findByRole("alert", {}, { timeout: 3000 });
    expect(field("city")).toHaveValue("Mossoró"); expect(field("street")).toHaveValue("Rua original"); expect(field("cep").checkValidity()).toBe(false);
  });
});
