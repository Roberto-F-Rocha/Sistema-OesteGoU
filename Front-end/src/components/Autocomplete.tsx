import { useEffect, useId, useRef, useState } from "react";
import { Check, ChevronsUpDown, Loader2 } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

export interface Suggestion { value: string; label: string; description?: string; }
interface Props {
  id?: string; name?: string; label: string; value: string; options: Suggestion[];
  onChange: (value: string) => void; onSelect: (option: Suggestion) => void;
  placeholder?: string; hint?: string; required?: boolean; disabled?: boolean;
  readOnly?: boolean; loading?: boolean; maxLength?: number; autoComplete?: string;
  validationMessage?: string;
  emptyMessage?: string;
}

export default function Autocomplete({ id, name, label, value, options, onChange, onSelect, placeholder, hint, required, disabled, readOnly, loading, maxLength, autoComplete = "off", validationMessage = "", emptyMessage = "Nenhuma sugestão. Você pode preencher manualmente." }: Props) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const listId = `${inputId}-options`;
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const expanded = open && !disabled && !readOnly;
  useEffect(() => { input.current?.setCustomValidity(validationMessage); }, [validationMessage]);
  useEffect(() => { setActive(-1); }, [value, options]);
  useEffect(() => { if (active >= 0) list.current?.children[active]?.scrollIntoView?.({ block: "nearest" }); }, [active]);
  function select(option: Suggestion) { onSelect(option); setOpen(false); setActive(-1); input.current?.focus(); }

  return <div className="relative min-w-0 space-y-2">
    <Label htmlFor={inputId}>{label}{required && <span aria-hidden="true" className="ml-1 text-destructive">*</span>}</Label>
    <div className="relative">
      <Input ref={input} id={inputId} name={name} value={value} placeholder={placeholder} required={required} disabled={disabled} readOnly={readOnly} maxLength={maxLength} autoComplete={autoComplete}
        role={readOnly ? undefined : "combobox"} aria-autocomplete={readOnly ? undefined : "list"} aria-expanded={readOnly ? undefined : expanded} aria-controls={expanded ? listId : undefined}
        aria-activedescendant={expanded && active >= 0 && options[active] ? `${listId}-${active}` : undefined} aria-describedby={hint ? `${inputId}-hint` : undefined}
        className={cn("pr-10", readOnly && "bg-muted/60")}
        onFocus={() => { if (!readOnly) setOpen(true); }} onBlur={() => { setOpen(false); setActive(-1); }}
        onChange={(event) => { onChange(event.target.value); setOpen(true); setActive(-1); }}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault(); setOpen(true);
            setActive((current) => options.length ? event.key === "ArrowDown" ? Math.min(current + 1, options.length - 1) : current < 0 ? options.length - 1 : Math.max(current - 1, 0) : -1);
          } else if (event.key === "Enter" && expanded && active >= 0 && options[active]) { event.preventDefault(); select(options[active]); }
          else if (event.key === "Escape" && expanded) { event.preventDefault(); event.stopPropagation(); setOpen(false); }
          else if (event.key === "Tab") setOpen(false);
        }} />
      <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-muted-foreground" aria-hidden="true">{loading ? <Loader2 className="h-4 w-4 animate-spin" /> : !readOnly && <ChevronsUpDown className="h-4 w-4" />}</span>
    </div>
    {expanded && <div className="absolute left-0 right-0 top-full z-30 mt-1 overflow-hidden rounded-xl border bg-popover text-popover-foreground shadow-xl">
      <ul ref={list} id={listId} role="listbox" aria-label={label} className="max-h-60 overflow-y-auto overscroll-contain p-1">
        {options.map((option, index) => <li key={option.value} id={`${listId}-${index}`} role="option" aria-selected={index === active} className={cn("flex min-h-11 cursor-pointer items-center justify-between gap-3 rounded-lg px-3 py-2 text-sm", active === index ? "bg-primary/10 text-primary" : "hover:bg-muted")}
          onMouseDown={(event) => event.preventDefault()} onMouseEnter={() => setActive(index)} onClick={() => select(option)}>
          <span className="min-w-0"><span className="block font-medium">{option.label}</span>{option.description && <span className="block text-xs text-muted-foreground">{option.description}</span>}</span>
          {value === option.label && <Check aria-hidden="true" className="h-4 w-4 shrink-0" />}
        </li>)}
      </ul>
      {!options.length && <p className="px-3 py-3 text-sm text-muted-foreground" role="status">{loading ? "Buscando sugestões…" : emptyMessage}</p>}
    </div>}
    {hint && <p id={`${inputId}-hint`} className="text-xs leading-relaxed text-muted-foreground">{hint}</p>}
  </div>;
}
