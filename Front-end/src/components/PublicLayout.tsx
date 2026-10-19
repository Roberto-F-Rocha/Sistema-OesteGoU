import { type ReactNode } from "react";
import { ArrowLeft, Bus, CheckCircle2, ShieldCheck } from "lucide-react";
import { Link } from "react-router-dom";
import Brand from "./Brand";
import DisplayPreferences from "./DisplayPreferences";
import InstallApp from "./InstallApp";

export default function PublicLayout({ children, wide = false }: { children: ReactNode; wide?: boolean }) {
  return <div className="min-h-screen bg-background">
    <a className="skip-link" href="#public-content">Ir para o conteúdo</a>
    <header className="border-b bg-card"><div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-4 sm:px-8"><Brand /><div className="flex items-center gap-2"><InstallApp /><DisplayPreferences /></div></div></header>
    <main id="public-content" tabIndex={-1} className={`mx-auto grid max-w-7xl gap-10 px-4 py-8 sm:px-8 lg:py-12 ${wide ? "lg:grid-cols-[minmax(0,0.75fr)_minmax(0,1.4fr)]" : "lg:grid-cols-2 lg:items-center"}`}>
      <section className="hidden self-start rounded-3xl bg-slate-950 p-10 text-white lg:block lg:sticky lg:top-8">
        <span className="inline-flex items-center gap-2 rounded-full border border-white/20 px-3 py-1.5 text-sm text-slate-200"><Bus aria-hidden="true" className="h-4 w-4" />Sua jornada, bem organizada</span>
        <h2 className="mt-8 text-4xl font-semibold leading-tight tracking-tight">Mais tranquilidade no caminho até a universidade.</h2>
        <p className="mt-5 leading-relaxed text-slate-300">Horários, viagens e comunicação reunidos em um único lugar. Para quem estuda, conduz e organiza o transporte.</p>
        <ul className="mt-10 space-y-5">{["Grade semanal com presença automática", "Avisos sobre sua rota e seus horários", "Informações e documentos protegidos"].map((text) => <li key={text} className="flex items-start gap-3 text-sm leading-relaxed"><CheckCircle2 aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0 text-sky-300" />{text}</li>)}</ul>
        <div className="mt-12 flex items-center gap-3 border-t border-white/15 pt-6 text-sm text-slate-300"><ShieldCheck aria-hidden="true" className="h-5 w-5 text-sky-300" />Acesso individual para cada perfil.</div>
      </section>
      <div className={`min-w-0 ${wide ? "" : "mx-auto w-full max-w-md"}`}><Link to="/" className="mb-6 inline-flex min-h-11 items-center gap-2 text-sm font-medium text-muted-foreground hover:text-primary"><ArrowLeft aria-hidden="true" className="h-4 w-4" />Voltar ao início</Link>{children}</div>
    </main>
    <footer className="mx-auto max-w-7xl px-4 py-6 text-center text-xs text-muted-foreground sm:px-8">OesteGoU · Transporte universitário com organização e cuidado</footer>
  </div>;
}
