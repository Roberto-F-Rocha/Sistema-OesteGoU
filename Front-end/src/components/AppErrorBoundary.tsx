import { Component, type ReactNode } from "react";

export default class AppErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() {
    if (!this.state.failed) return this.props.children;
    return <main className="mx-auto flex min-h-[100dvh] max-w-lg flex-col justify-center gap-5 px-6 py-12"><img src="/icons/icon-192.png" alt="OesteGoU" width="72" height="72" className="rounded-2xl" /><h1 className="text-2xl font-semibold">Vamos abrir novamente?</h1><p role="alert" className="text-muted-foreground">Não foi possível carregar esta tela. Confira sua conexão e reabra o aplicativo. Seu acesso salvo será mantido.</p><button type="button" onClick={() => window.location.reload()} className="min-h-11 rounded-lg bg-primary px-5 py-3 font-semibold text-primary-foreground">Reabrir aplicativo</button></main>;
  }
}
