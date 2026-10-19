// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import StepForm, { FormStep } from "@/components/StepForm";
afterEach(cleanup);
describe("cadastro em etapas", () => {
  it("valida cada etapa e mantém o preenchimento ao avançar e voltar", () => {
    const submit = vi.fn();
    render(<StepForm onSubmit={submit}><FormStep title="Conta"><label>Nome<input required /></label></FormStep><FormStep title="Apoio"><label>Orientação<input /></label></FormStep></StepForm>);
    fireEvent.click(screen.getByRole("button", { name: "Continuar" })); expect(screen.getByRole("alert")).toBeVisible(); expect(submit).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText("Nome"), { target: { value: "Aluno" } });
    fireEvent.click(screen.getByRole("button", { name: "Continuar" })); expect(screen.getByLabelText("Nome")).not.toBeVisible();
    fireEvent.change(screen.getByLabelText("Orientação"), { target: { value: "Auxílio na escada" } });
    fireEvent.click(screen.getByRole("button", { name: "Voltar" })); expect(screen.getByLabelText("Nome")).toHaveValue("Aluno");
    fireEvent.click(screen.getByRole("button", { name: "Continuar" })); expect(screen.getByLabelText("Orientação")).toHaveValue("Auxílio na escada");
    expect(submit).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Criar conta" })); expect(submit).toHaveBeenCalledTimes(1);
  });
});
