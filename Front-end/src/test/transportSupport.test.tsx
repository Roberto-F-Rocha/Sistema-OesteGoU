// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { useState } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import AccessibilityFields, { type AccessibilityData } from "@/components/AccessibilityFields";
function Harness({ initial = { accessibilityCategories: [], accessibilityNeeds: "" } }: { initial?: AccessibilityData }) { const [value, setValue] = useState(initial); return <><AccessibilityFields value={value} onChange={setValue} /><output data-testid="categories">{value.accessibilityCategories.join(",")}</output></>; }
afterEach(cleanup);
describe("apoio no transporte", () => {
  it("começa opcional e separa prioridade da configuração visual do aplicativo", () => {
    render(<Harness />);
    expect(screen.getByLabelText("Pessoa com deficiência (PCD)")).not.toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Informar apoio ou prioridade" }));
    fireEvent.click(screen.getByLabelText("Pessoa com deficiência (PCD)"));
    expect(screen.getByTestId("categories")).toHaveTextContent("pcd");
    expect(screen.getByText(/Sua prioridade permanece em qualquer turno/)).toHaveAttribute("role", "status");
    expect(screen.queryByLabelText("Modo de cores")).not.toBeInTheDocument();
  });
  it("acumula sugestões sem apagar orientações próprias e permite desfazê-las", () => {
    render(<Harness initial={{ accessibilityCategories: ["reduced_mobility"], accessibilityNeeds: "Aguarde na porta." }} />);
    fireEvent.click(screen.getByRole("button", { name: "Comunicação por escrito" }));
    expect(screen.getByLabelText("Orientações para a equipe (opcional)")).toHaveValue("Aguarde na porta. Comunicação por escrito.");
    fireEvent.click(screen.getByRole("button", { name: "Comunicação por escrito" }));
    expect(screen.getByLabelText("Orientações para a equipe (opcional)")).toHaveValue("Aguarde na porta.");
    fireEvent.click(screen.getByLabelText(/Mobilidade reduzida/)); fireEvent.click(screen.getByLabelText(/Mobilidade reduzida/));
    expect(screen.getByLabelText("Orientações para a equipe (opcional)")).toHaveValue("Aguarde na porta.");
  });
});
