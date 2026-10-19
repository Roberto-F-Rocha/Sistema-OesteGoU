import { ArrowRight, Bell, Bus, CalendarCheck, Check, GraduationCap, MapPin, ShieldCheck, Truck } from "lucide-react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import Brand from "@/components/Brand";
import DisplayPreferences from "@/components/DisplayPreferences";
import InstallApp from "@/components/InstallApp";

export default function Index() {
  return <div className="min-h-screen bg-background">
    <a href="#home-content" className="skip-link">Ir para o conteúdo</a>
    <header className="border-b bg-card"><nav aria-label="Navegação inicial" className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-4 sm:px-8"><Brand /><div className="flex items-center gap-2"><InstallApp /><DisplayPreferences /><Button asChild><Link to="/login">Entrar<ArrowRight aria-hidden="true" /></Link></Button></div></nav></header>
    <main id="home-content" tabIndex={-1}>
      <section className="mx-auto grid max-w-7xl items-center gap-10 px-4 py-12 sm:px-8 lg:grid-cols-[1.1fr_1fr] lg:gap-16 lg:py-20">
        <div>
          <span className="inline-flex items-center gap-2 rounded-full border border-primary/20 bg-primary/5 px-3 py-1.5 text-sm font-medium text-primary"><Bus aria-hidden="true" className="h-4 w-4" />Transporte universitário conectado</span>
          <h1 className="mt-6 max-w-2xl text-4xl font-semibold leading-tight tracking-tight sm:text-5xl lg:text-6xl">O caminho para estudar começa com <span className="text-primary">mais organização.</span></h1>
          <p className="mt-6 max-w-xl text-lg leading-relaxed text-muted-foreground">Viagens, horários e avisos em um só lugar. Uma experiência simples para alunos, motoristas e municípios.</p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row"><Button asChild size="lg"><Link to="/login">Acessar o sistema<ArrowRight aria-hidden="true" /></Link></Button><Button asChild size="lg" variant="outline"><Link to="/cadastro/aluno">Criar conta de aluno</Link></Button></div>
          <p className="mt-5 flex items-center gap-2 text-sm text-muted-foreground"><ShieldCheck aria-hidden="true" className="h-4 w-4 shrink-0" />Acesso individual e gestão pelo seu município.</p>
        </div>
        <div className="relative min-w-0 rounded-3xl border bg-card p-5 shadow-xl shadow-slate-200/60 sm:p-8">
          <div className="flex items-start justify-between gap-4 border-b pb-5"><div><p className="text-xs font-semibold uppercase tracking-widest text-primary">Sua jornada</p><h2 className="mt-2 text-xl font-semibold">Da sua cidade à universidade</h2></div><span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-primary text-primary-foreground"><Bus aria-hidden="true" className="h-6 w-6" /></span></div>
          <ol className="my-7 space-y-6">{[{ icon: MapPin, title: "Seu ponto de embarque", text: "Localização e horário sempre à mão." }, { icon: CalendarCheck, title: "Sua grade semanal", text: "Presença automática e alterações por data." }, { icon: GraduationCap, title: "Sua instituição", text: "Ida e volta organizadas para a sua rotina." }].map(({ icon: Icon, title, text }, index) => <li key={title} className="relative flex items-start gap-4">{index < 2 && <span aria-hidden="true" className="absolute bottom-[-1.5rem] left-[1.35rem] top-11 border-l-2 border-dashed border-border" />}<span className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-full border bg-background"><Icon aria-hidden="true" className="h-5 w-5 text-primary" /></span><div className="pt-1"><h3 className="font-semibold">{title}</h3><p className="mt-1 text-sm text-muted-foreground">{text}</p></div></li>)}</ol>
          <div className="flex items-start gap-3 rounded-xl border border-primary/15 bg-primary/5 p-4"><Bell aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0 text-primary" /><p className="text-sm leading-relaxed">Receba avisos de atrasos, mudanças na viagem e atualizações importantes.</p></div>
        </div>
      </section>
      <section aria-labelledby="home-profiles" className="border-y bg-card"><div className="mx-auto max-w-7xl px-4 py-12 sm:px-8"><div className="mb-8 max-w-2xl"><p className="text-xs font-semibold uppercase tracking-widest text-primary">Uma plataforma, três perspectivas</p><h2 id="home-profiles" className="mt-3 text-3xl font-semibold">Cada pessoa encontra o que precisa.</h2></div><div className="grid gap-5 md:grid-cols-3">{[
        { icon: GraduationCap, title: "Para quem estuda", text: "Organize a grade, avise ausências e acompanhe seus documentos.", items: ["Viagens por data", "Cadastro e acessibilidade", "Avisos sobre sua rota"] },
        { icon: Truck, title: "Para quem conduz", text: "Consulte a escala e os passageiros e registre os embarques.", items: ["Lista por viagem e turno", "Embarque com QR Code", "Avisos de atraso e manutenção"] },
        { icon: ShieldCheck, title: "Para quem administra", text: "Coordene o transporte do município com informações reunidas.", items: ["Rotas, veículos e responsáveis", "Matrículas e solicitações", "Relatórios e histórico de ações"] },
      ].map(({ icon: Icon, title, text, items }) => <article key={title} className="rounded-2xl border bg-background/60 p-6"><Icon aria-hidden="true" className="h-7 w-7 text-primary" /><h3 className="mt-5 text-xl font-semibold">{title}</h3><p className="mt-3 text-sm leading-relaxed text-muted-foreground">{text}</p><ul className="mt-5 space-y-3">{items.map((item) => <li key={item} className="flex items-start gap-2 text-sm"><Check aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-primary" />{item}</li>)}</ul></article>)}</div></div></section>
    </main>
    <footer className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-7 text-sm text-muted-foreground sm:px-8"><Brand /><span>© {new Date().getFullYear()} OesteGoU · Transporte universitário</span></footer>
  </div>;
}
