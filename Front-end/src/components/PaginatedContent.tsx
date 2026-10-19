import { Children, cloneElement, isValidElement, useId, useRef, useState, type ReactNode, type ReactElement, type CSSProperties } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "./ui/button";

interface Props { children: ReactNode; label: string; pageSize?: number; table?: boolean; list?: boolean; colSpan?: number; resetKey?: string; preserve?: boolean; }
export default function PaginatedContent({ children, label, pageSize = 6, table = false, list = false, colSpan = 1, resetKey = "", preserve = false }: Props) {
  const items = Children.toArray(children);
  const [state, setState] = useState({ page: 1, size: pageSize, key: resetKey });
  const id = useId();
  const navigation = useRef<HTMLElement>(null);
  const pages = Math.max(1, Math.ceil(items.length / state.size));
  const page = state.key === resetKey ? Math.min(state.page, pages) : 1;
  const start = (page - 1) * state.size;
  function go(next: number) {
    setState({ page: Math.max(1, Math.min(next, pages)), size: state.size, key: resetKey });
    requestAnimationFrame(() => navigation.current?.querySelector<HTMLElement>('[aria-current="page"]')?.focus({ preventScroll: true }));
  }
  const numbers = [...new Set([1, page - 1, page, page + 1, pages])].filter((number) => number > 0 && number <= pages).sort((a, b) => a - b);
  const controls = items.length > Math.min(pageSize, state.size) && <nav ref={navigation} aria-label={`Paginação: ${label}`} className="col-span-full mt-4 flex flex-wrap items-center justify-between gap-3 border-t pt-4">
    <div className="space-y-1"><p role="status" aria-live="polite" aria-atomic="true" className="text-sm text-muted-foreground">{start + 1}–{Math.min(start + state.size, items.length)} de {items.length}</p><div className="flex items-center gap-2 text-xs text-muted-foreground"><label htmlFor={id}>Por página</label><select id={id} value={state.size} onChange={(event) => setState({ page: 1, size: Number(event.target.value), key: resetKey })} className="min-h-11 rounded-lg border border-input bg-card px-2 text-sm text-foreground">{[...new Set([pageSize, 10, 20])].sort((a, b) => a - b).map((size) => <option key={size} value={size}>{size}</option>)}</select></div></div>
    <div className="flex flex-wrap items-center gap-1"><Button type="button" variant="outline" size="icon" aria-label="Página anterior" disabled={page === 1} onClick={() => go(page - 1)}><ChevronLeft aria-hidden="true" /></Button>{numbers.map((number, index) => <span key={number} className="inline-flex items-center gap-1">{index > 0 && number - numbers[index - 1] > 1 && <span aria-hidden="true" className="px-1">…</span>}<Button type="button" variant={number === page ? "default" : "outline"} size="icon" aria-label={`Página ${number}`} aria-current={number === page ? "page" : undefined} onClick={() => go(number)}>{number}</Button></span>)}<Button type="button" variant="outline" size="icon" aria-label="Próxima página" disabled={page === pages} onClick={() => go(page + 1)}><ChevronRight aria-hidden="true" /></Button></div>
  </nav>;
  const visible = preserve ? items.map((item, index) => {
    if (!isValidElement(item)) return index >= start && index < start + state.size ? item : null;
    const node = item as ReactElement<{ hidden?: boolean; style?: CSSProperties }>;
    const hidden = index < start || index >= start + state.size;
    return cloneElement(node, { hidden, style: { ...node.props.style, ...(hidden ? { display: "none" } : {}) } });
  }) : items.slice(start, start + state.size);
  return <>{visible}{table ? controls && <tr><td colSpan={colSpan} className="px-4 pb-4"><div className="sticky left-4 max-w-[calc(100vw-4rem)]">{controls}</div></td></tr> : list ? controls && <li className="col-span-full list-none px-4 pb-4">{controls}</li> : controls}</>;
}
