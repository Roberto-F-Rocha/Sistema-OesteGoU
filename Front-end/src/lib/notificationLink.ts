export function notificationHome(role?: string) {
  return role === "admin" ? "/admin/notificacoes" : role === "driver" ? "/motorista/notificacoes" : "/aluno/notificacoes";
}

export function notificationLink(link?: string | null, role?: string) {
  const home = notificationHome(role);
  if (!link || link === "/" || ["/notifications", "/notificacoes", "/admin/notificacao"].includes(link)) return home;
  // Notifications only navigate within this application.
  if (!link.startsWith("/") || link.startsWith("//") || link.includes("\\")) return home;
  if (link.startsWith("/driver/routes") || link.startsWith("/motorista/rotas")) return "/motorista";
  return link.replace(/^\/driver(?=\/|$)/, "/motorista").replace(/^\/student(?=\/|$)/, "/aluno");
}
