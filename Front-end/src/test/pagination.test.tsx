// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import PaginatedContent from "@/components/PaginatedContent";
afterEach(cleanup);
const rows = (count: number) => Array.from({ length: count }, (_, index) => <div key={index}>Registro {index + 1}</div>);
describe("listas paginadas", () => {
  it("limita a lista, permite chegar ao último resultado e anuncia a página", () => {
    render(<PaginatedContent label="Alunos" pageSize={10}>{rows(27)}</PaginatedContent>);
    expect(screen.getByText("Registro 1")).toBeVisible(); expect(screen.queryByText("Registro 11")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Página anterior" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Página 3" }));
    expect(screen.getByText("Registro 27")).toBeVisible(); expect(screen.getByRole("status")).toHaveTextContent("21–27 de 27");
    expect(screen.getByRole("button", { name: "Página 3" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("button", { name: "Próxima página" })).toBeDisabled();
  });
  it("reinicia após filtro e ajusta a quantidade sem deixar uma página vazia", () => {
    const { rerender } = render(<PaginatedContent label="Busca" resetKey="" pageSize={10}>{rows(27)}</PaginatedContent>);
    fireEvent.click(screen.getByRole("button", { name: "Página 3" }));
    rerender(<PaginatedContent label="Busca" resetKey="busca" pageSize={10}>{rows(23)}</PaginatedContent>);
    expect(screen.getByText("Registro 1")).toBeVisible();
    fireEvent.change(screen.getByLabelText("Por página"), { target: { value: "20" } });
    expect(screen.getByText("Registro 20")).toBeVisible(); expect(screen.queryByText("Registro 21")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Próxima página" }));
    rerender(<PaginatedContent label="Busca" resetKey="busca" pageSize={10}>{rows(2)}</PaginatedContent>);
    expect(screen.getByText("Registro 1")).toBeVisible(); expect(screen.queryByRole("navigation")).not.toBeInTheDocument();
  });
  it("mantém o arquivo selecionado ao paginar formulários de matrícula", () => {
    render(<PaginatedContent label="Matrículas" pageSize={1} preserve>{[1, 2].map((id) => <form key={id}><label>Arquivo {id}<input type="file" /></label></form>)}</PaginatedContent>);
    const input = screen.getByLabelText("Arquivo 1"); const file = new File(["fixture"], "comprovante.pdf", { type: "application/pdf" });
    fireEvent.change(input, { target: { files: [file] } });
    fireEvent.click(screen.getByRole("button", { name: "Próxima página" })); expect(input).not.toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Página anterior" }));
    expect(screen.getByLabelText("Arquivo 1")).toBe(input); expect((input as HTMLInputElement).files?.[0]).toBe(file);
  });
  it("coloca os controles em uma célula válida quando a lista é uma tabela", () => {
    const { container } = render(<table><tbody><PaginatedContent label="Tabela" pageSize={2} table colSpan={3}>{[1, 2, 3].map((id) => <tr key={id}><td>Item {id}</td><td>Dados</td><td>Ação</td></tr>)}</PaginatedContent></tbody></table>);
    expect(container.querySelector("tbody > tr:last-child > td")).toHaveAttribute("colspan", "3");
    expect(screen.getByRole("navigation", { name: "Paginação: Tabela" })).toBeVisible();
  });
  it("preserva a semântica das listas de passageiros", () => {
    const { container } = render(<ul><PaginatedContent label="Passageiros" list pageSize={2}>{[1, 2, 3].map((id) => <li key={id}>Passageiro {id}</li>)}</PaginatedContent></ul>);
    expect(container.querySelectorAll("ul > li")).toHaveLength(3);
    expect(container.querySelector("ul > li:last-child > nav")).toHaveAttribute("aria-label", "Paginação: Passageiros");
  });
});
