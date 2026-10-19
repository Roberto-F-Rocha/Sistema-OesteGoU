import { type ReactNode, useEffect, useRef, useState } from "react";
import { NavLink, useLocation, useNavigate } from "react-router-dom";
import { ChevronRight, KeyRound, LogOut, MapPin, Menu, Search, X } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useNotifications } from "@/contexts/NotificationContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import NotificationBell from "@/components/notifications/NotificationBell";
import DisplayPreferences from "./DisplayPreferences";
import InstallApp from "./InstallApp";
import Brand from "./Brand";
import { api } from "@/lib/api";
import { normalizeLocation } from "@/lib/locations";
interface NavItem { label: string; path: string; icon: React.ElementType; group?: string; }
interface DashboardLayoutProps { children: ReactNode; navItems: NavItem[]; title: string; }
function UserAvatar({ name, photo }: { name?: string; photo?: string | null }) {
  const [src, setSrc] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const initial = name?.trim()?.[0]?.toUpperCase() ?? "U";

  useEffect(() => {
    let objectUrl: string | null = null;
    let active = true;
    setFailed(false);
    setSrc(null);

    async function loadPhoto() {
      if (!photo) return;
      if (photo.startsWith("blob:")) { if (active) setSrc(photo); return; }
      if (photo.startsWith("http") && !photo.includes("/documents/")) { if (active) setSrc(photo); return; }
      try {
        const response = await api.get(photo, { responseType: "blob" });
        objectUrl = URL.createObjectURL(response.data);
        if (active) setSrc(objectUrl);
      } catch { if (active) setFailed(true); }
    }

    loadPhoto();
    return () => { active = false; if (objectUrl) URL.revokeObjectURL(objectUrl); };
  }, [photo]);

  if (src && !failed) return <img src={src} alt={name ? `Foto de ${name}` : "Foto de perfil"} onError={() => setFailed(true)} className="w-8 h-8 rounded-full object-cover border border-sidebar-border bg-sidebar-primary/20 shrink-0" />;
  return <div className="w-8 h-8 rounded-full bg-sidebar-primary/20 flex items-center justify-center text-sidebar-primary font-heading font-bold text-sm shrink-0">{initial}</div>;
}

export default function DashboardLayout({ children, navItems, title }: DashboardLayoutProps) {
  const { user, logout } = useAuth();
  const { unreadCount } = useNotifications();
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [leaving, setLeaving] = useState(false);
  const main = useRef<HTMLElement>(null);
  const current = navItems.find((item) => item.path === location.pathname);
  const quickPaths = user?.role === "student" ? ["/aluno", "/aluno/horarios", "/aluno/notificacoes", "/aluno/perfil"] : user?.role === "driver" ? ["/motorista", "/motorista/embarque", "/motorista/alunos", "/motorista/notificacoes"] : ["/admin", "/admin/operacao", "/admin/alunos", "/admin/notificacoes"];
  const quickLabels = user?.role === "student" ? ["Viagens", "Horários", "Avisos", "Cadastro"] : user?.role === "driver" ? ["Escala", "Embarque", "Alunos", "Avisos"] : ["Resumo", "Operação", "Alunos", "Avisos"];
  const pageName = current?.label ?? title;
  const groups = [...new Set(navItems.map((item) => item.group ?? "Navegação"))];
  useEffect(() => { document.title = pageName + " · OesteGoU"; }, [pageName]);
  useEffect(() => {
    setMobileOpen(false); setQuery("");
    const frame = window.requestAnimationFrame(() => { main.current?.focus({ preventScroll: true }); window.scrollTo(0, 0); });
    return () => window.cancelAnimationFrame(frame);
  }, [location.pathname]);
  async function handleLogout() { setLeaving(true); try { await logout(); navigate("/", { replace: true }); } finally { setLeaving(false); } }
  function navigation(surface: string) {
    const visible = navItems.filter((item) => normalizeLocation(item.label).includes(normalizeLocation(query)));
    return <>
      <div className="border-b border-sidebar-border p-5"><Brand inverse subtitle={title} to={navItems[0]?.path} /></div>
      {navItems.length > 7 && <div className="px-4 pt-4"><div className="relative"><Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-300" /><Input id={surface + "-navigation-search"} aria-label="Buscar no menu" placeholder="Buscar no menu" value={query} onChange={(event) => setQuery(event.target.value)} className="border-slate-600 bg-white/5 pl-10 pr-10 text-white placeholder:text-slate-300 focus-visible:ring-sky-300" />{query && <button aria-label="Limpar busca do menu" className="absolute inset-y-0 right-1 flex w-10 items-center justify-center rounded-md text-slate-200" onClick={() => setQuery("")}><X aria-hidden="true" className="h-4 w-4" /></button>}</div></div>}
      <nav aria-label="Navegação principal" className="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain px-3 py-5">
        {groups.map((group) => { const items = visible.filter((item) => (item.group ?? "Navegação") === group); return items.length > 0 && <div key={group}>{groups.length > 1 && <p className="mb-2 px-3 text-xs font-semibold uppercase tracking-[0.12em] text-slate-300">{group}</p>}<ul className="space-y-1">{items.map((item) => {
          const badge = item.path.includes("notificacoes") ? unreadCount : 0;
          return <li key={item.path}><NavLink to={item.path} end onClick={() => setMobileOpen(false)} className={({ isActive }) => "group flex min-h-11 items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition-colors " + (isActive ? "bg-sidebar-accent font-semibold text-sidebar-primary shadow-sm ring-1 ring-white/10" : "text-slate-200 hover:bg-white/10 hover:text-white")}><item.icon aria-hidden="true" className="h-[18px] w-[18px] shrink-0" /><span className="min-w-0 flex-1">{item.label}</span>{badge > 0 && <span aria-label={badge + " notificações não lidas"} className="flex min-h-5 min-w-5 items-center justify-center rounded-full bg-sky-300 px-1.5 text-xs font-bold text-slate-950">{badge > 99 ? "99+" : badge}</span>}</NavLink></li>;
        })}</ul></div>; })}
        {!visible.length && <p role="status" className="px-3 text-sm text-slate-200">Nenhuma página encontrada. Tente outro termo.</p>}
      </nav>
      <div className="shrink-0 space-y-3 border-t border-sidebar-border p-4">
        <div className="flex min-w-0 items-center gap-3"><UserAvatar name={user?.name} photo={user?.photo} /><div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold text-white">{user?.name}</p><p className="truncate text-xs text-slate-300">{user?.email}</p></div></div>
        {user?.role !== "student" && <NavLink to="/alterar-senha" className="flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm text-slate-200 hover:bg-white/10"><KeyRound aria-hidden="true" className="h-4 w-4" />Alterar senha</NavLink>}
        <Button variant="ghost" className="w-full justify-start text-slate-200 hover:bg-white/10 hover:text-white" onClick={() => void handleLogout()} disabled={leaving}><LogOut aria-hidden="true" />{leaving ? "Saindo…" : "Sair"}</Button>
      </div>
    </>;
  }
  return <div className="dashboard-shell min-h-screen bg-background pb-[calc(4.5rem+env(safe-area-inset-bottom))] md:pb-0 md:pl-72">
    <a href="#main-content" className="skip-link">Ir para o conteúdo</a>
    <aside aria-label="Menu lateral" className="fixed inset-y-0 left-0 z-40 hidden w-72 flex-col border-r border-sidebar-border bg-sidebar md:flex">{navigation("desktop")}</aside>
    <div className="flex min-h-screen min-w-0 flex-col">
      <header className="sticky top-0 z-30 flex min-h-[76px] items-center justify-between gap-3 border-b bg-card/95 px-4 py-3 backdrop-blur-sm sm:px-6 lg:px-8">
        <div className="flex min-w-0 items-center gap-3">
          <Sheet open={mobileOpen} onOpenChange={setMobileOpen}><SheetTrigger asChild><Button variant="outline" size="icon" className="shrink-0 md:hidden" aria-label="Abrir menu de navegação"><Menu aria-hidden="true" /></Button></SheetTrigger><SheetContent side="left" aria-describedby={undefined} className="flex w-[min(20rem,calc(100vw-2rem))] flex-col gap-0 border-sidebar-border bg-sidebar p-0 text-sidebar-foreground"><SheetTitle className="sr-only">Menu de navegação</SheetTitle>{navigation("mobile")}</SheetContent></Sheet>
          <nav aria-label="Localização atual" className="min-w-0"><ol className="flex min-w-0 items-center gap-2 text-sm"><li className="hidden text-muted-foreground sm:block">{user?.role === "admin" ? "Administração" : user?.role === "driver" ? "Motorista" : "Aluno"}</li><li aria-hidden="true" className="hidden sm:block"><ChevronRight className="h-4 w-4 text-muted-foreground" /></li><li aria-current="page" className="truncate font-semibold">{pageName}</li></ol><p className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground"><MapPin aria-hidden="true" className="h-3 w-3 shrink-0" /><span className="truncate">{user?.city?.name} / {user?.city?.state}</span></p></nav>
        </div>
        <div className="flex shrink-0 items-center gap-1 sm:gap-2"><InstallApp /><DisplayPreferences /><NotificationBell /></div>
      </header>
      <main id="main-content" ref={main} tabIndex={-1} aria-label={pageName} className="app-content min-w-0 flex-1 px-4 py-6 outline-none sm:px-6 lg:px-8 lg:py-8">{children}</main>
      <footer className="flex flex-wrap items-center justify-between gap-2 border-t px-4 py-4 text-xs text-muted-foreground sm:px-6 lg:px-8"><span>OesteGoU · Transporte universitário</span><span>Organização para cada jornada.</span></footer>
    </div>
    <nav aria-label="Acesso rápido no celular" className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-4 border-t bg-card pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)] pb-[env(safe-area-inset-bottom)] md:hidden">
      {quickPaths.map((path, index) => { const item = navItems.find((entry) => entry.path === path); if (!item) return null; return <NavLink key={path} to={path} end aria-label={`Acesso rápido: ${item.label}`} className={({ isActive }) => `flex min-h-[4.5rem] min-w-0 flex-col items-center justify-center gap-1 px-1 py-2 text-xs ${isActive ? "bg-primary/10 font-semibold text-primary" : "text-muted-foreground hover:bg-muted"}`}><item.icon aria-hidden="true" className="h-5 w-5" /><span>{quickLabels[index]}</span>{path.includes("notificacoes") && unreadCount > 0 && <span className="sr-only">{unreadCount} não lidas</span>}</NavLink>; })}
    </nav>
  </div>;
}
