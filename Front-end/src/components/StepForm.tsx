import { Children, useRef, useState, type FormEvent, type ReactElement, type ReactNode } from "react";
import { ArrowLeft, ArrowRight, Check } from "lucide-react";
import { Button } from "./ui/button";

export function FormStep({ children }: { title: string; children: ReactNode }) { return <>{children}</>; }
export default function StepForm({ children, onSubmit, busy = false, validateStep }: { children: ReactNode; onSubmit: (event: FormEvent<HTMLFormElement>) => void; busy?: boolean; validateStep?: (index: number) => string | null }) {
  const steps = Children.toArray(children) as ReactElement<{ title: string; children: ReactNode }>[];
  const [step, setStep] = useState(0); const [completed, setCompleted] = useState(0); const [error, setError] = useState("");
  const form = useRef<HTMLFormElement>(null); const heading = useRef<HTMLHeadingElement>(null);
  function show(index: number) {
    setStep(index); setError("");
    requestAnimationFrame(() => { heading.current?.focus({ preventScroll: true }); heading.current?.scrollIntoView?.({ block: "start", behavior: "instant" }); });
  }
  function validate(index: number) {
    const fieldset = form.current?.querySelector<HTMLFieldSetElement>(`[data-form-step="${index}"]`);
    if (!fieldset) return false;
    const wasDisabled = fieldset.disabled; fieldset.disabled = false;
    const invalid = [...fieldset.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>("input,select,textarea")].find((field) => !field.checkValidity());
    fieldset.disabled = wasDisabled;
    const message = invalid ? undefined : validateStep?.(index);
    if (invalid || message) {
      show(index); setError(message || "Confira os campos destacados antes de continuar.");
      if (invalid) requestAnimationFrame(() => { invalid.focus(); invalid.reportValidity(); });
      return false;
    }
    return true;
  }
  function next() { if (validate(step)) { setCompleted((current) => Math.max(current, step + 1)); show(step + 1); } }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (busy) return;
    if (step < steps.length - 1) { next(); return; }
    for (let index = 0; index < steps.length; index++) if (!validate(index)) return;
    onSubmit(event);
  }
  return <form ref={form} onSubmit={submit} noValidate className="space-y-6 rounded-2xl border bg-card p-5 sm:p-8">
    <nav aria-label="Etapas do cadastro"><ol className="grid grid-cols-2 gap-2 sm:grid-cols-4">{steps.map((item, index) => <li key={item.props.title}><button type="button" disabled={index > completed || busy} aria-current={index === step ? "step" : undefined} onClick={() => show(index)} className={`flex min-h-14 w-full items-center gap-2 rounded-xl border px-3 py-2 text-left text-sm disabled:opacity-60 ${index === step ? "border-primary bg-primary/10 font-semibold text-primary" : "border-border text-muted-foreground"}`}><span aria-hidden="true" className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border">{index < step ? <Check className="h-4 w-4" /> : index + 1}</span>{item.props.title}</button></li>)}</ol></nav>
    <div><p role="status" className="text-xs font-medium text-muted-foreground">Etapa {step + 1} de {steps.length}</p><h2 ref={heading} tabIndex={-1} className="mt-1 text-xl font-semibold">{steps[step]?.props.title}</h2></div>
    {error && <p role="alert" className="rounded-lg border border-destructive/30 p-3 text-sm text-destructive">{error}</p>}
    {steps.map((item, index) => <fieldset key={item.props.title} data-form-step={index} hidden={step !== index} disabled={step !== index || busy} className="min-w-0"><legend className="sr-only">{item.props.title}</legend><div className="grid gap-5 sm:grid-cols-2">{item.props.children}</div></fieldset>)}
    <div className="flex flex-wrap justify-between gap-3 border-t pt-5"><Button type="button" variant="outline" disabled={step === 0 || busy} onClick={() => show(step - 1)}><ArrowLeft aria-hidden="true" />Voltar</Button>{step < steps.length - 1 ? <Button key="continue" type="button" disabled={busy} onClick={(event) => { event.preventDefault(); next(); }}>Continuar<ArrowRight aria-hidden="true" /></Button> : <Button key="submit" type="submit" disabled={busy}>{busy ? "Enviando cadastro…" : "Criar conta"}</Button>}</div>
  </form>;
}
