import ExcelJS from "exceljs";
import PDFDocument from "pdfkit";
import { prisma } from "../lib/prisma";
import { localDate, validDate } from "../utils/tripDate";
import { createAuditLog, getRequestAuditData } from "../utils/audit";
import { operationHandler } from "./operationController";

type Section = { name: string; columns: string[]; rows: (string | number | null)[][] };
const dateTime = (date?: Date | null) => date ? date.toLocaleString("pt-BR", { timeZone: "America/Fortaleza" }) : "";
const labels = { confirmed: "Previsto", canceled: "Ausência informada/cancelada", absent: "Não embarcou", pending: "Pendente", approved: "Aprovado", rejected: "Rejeitado", active: "Ativo", inactive: "Encerrado", open: "Aberto", in_progress: "Em andamento", resolved: "Resolvido", high: "Alta", medium: "Média", low: "Baixa" };
const label = (value: string) => labels[value] ?? value;

export async function collectReport(cityId: number, from: string, to: string): Promise<Section[]> {
  const dateRange = { gte: new Date(`${from}T00:00:00-03:00`), lt: new Date(new Date(`${to}T00:00:00-03:00`).getTime() + 86400000) };
  const [trips, periods, requests, agreements, tickets] = await Promise.all([
    prisma.tripOccurrence.findMany({ where: { serviceDate: { gte: from, lte: to }, OR: [{ route: { cityId } }, { userCityIdSnapshot: cityId }] }, include: { user: { select: { nome: true, institution: true } }, route: { select: { name: true } }, schedule: true, boarding: { include: { recordedBy: { select: { nome: true } } } } }, orderBy: [{ serviceDate: "asc" }, { departureAt: "asc" }], take: 10001 }),
    prisma.enrollmentRequirement.findMany({ where: { period: { cityId, startsOn: { lte: to }, dueOn: { gte: from } } }, include: { period: true, user: { select: { nome: true } } }, take: 10001 }),
    prisma.studentRequest.findMany({ where: { createdAt: dateRange, OR: [{ cityId }, { targetCityId: cityId }] }, include: { user: { select: { nome: true } } }, take: 10001 }),
    prisma.cityAgreement.findMany({ where: { createdAt: { lt: dateRange.lt }, OR: [{ requesterCityId: cityId }, { partnerCityId: cityId }] }, include: { requesterCity: true, partnerCity: true, shares: { include: { route: { select: { name: true, cityId: true } } } } }, take: 10001 }),
    prisma.maintenanceTicket.findMany({ where: { cityId, createdAt: dateRange }, include: { vehicle: true, openedBy: { select: { nome: true } } }, take: 10001 }),
  ]);
  if ([trips, periods, requests, agreements, tickets].some((items) => items.length > 10000)) throw new Error("Relatório excede 10.000 registros por seção. Reduza o período.");
  const routeCities = await prisma.transportRoute.findMany({ where: { id: { in: [...new Set(trips.map((trip) => trip.routeId).filter((id): id is number => id !== null))] } }, select: { id: true, cityId: true } });
  const suspensions = await prisma.suspension.findMany({ where: { active: true, startsOn: { lte: to }, endsOn: { gte: from }, cityId: { in: [...new Set(routeCities.map((route) => route.cityId))] } } });
  const suspended = (routeId: number, date: string) => suspensions.some((item) => item.cityId === routeCities.find((route) => route.id === routeId)?.cityId && item.startsOn <= date && item.endsOn >= date && Array.isArray(item.routeIds) && (!item.routeIds.length || item.routeIds.includes(routeId)));
  const base = (trip) => [trip.serviceDate, trip.schedule.type, trip.schedule.time, trip.route?.name ?? "", trip.user.nome];
  const cities = await prisma.city.findMany({ where: { id: { in: [...new Set(requests.flatMap((item) => [item.cityId, item.targetCityId]).filter((id): id is number => Boolean(id)))] } }, select: { id: true, name: true, state: true } });
  const cityName = (id: number) => { const city = cities.find((item) => item.id === id); return city ? `${city.name}/${city.state}` : ""; };
  const reasons = { student_absence: "Ausência informada pelo aluno", plan_removed: "Horário retirado da grade", city_transfer: "Transferência de município", did_not_board: "Não embarcou", driver_exception: "Inclusão excepcional pelo motorista", shift_change: "Troca de turno nesta data", return_change: "Troca somente da volta", attendance_restored: "Presença restabelecida" };
  const occupancy = new Map<string, { date: string; routeId: number; name: string; time: string; predicted: number; boarded: number }>();
  for (const trip of trips) {
    if (!trip.routeId) continue;
    const key = `${trip.serviceDate}/${trip.routeId}`;
    const row = occupancy.get(key) ?? { date: trip.serviceDate, routeId: trip.routeId, name: trip.route.name, time: trip.schedule.time, predicted: 0, boarded: 0 };
    if (trip.status !== "canceled") row.predicted++;
    if (trip.boarding) row.boarded++;
    occupancy.set(key, row);
  }
  const occupancyRows = [];
  for (const row of occupancy.values()) {
    const run = await prisma.routeRun.findUnique({ where: { routeId_serviceDate: { routeId: row.routeId, serviceDate: row.date } }, include: { vehicle: true } });
    const snapshot = await prisma.routeCapacityState.findUnique({ where: { routeId_serviceDate: { routeId: row.routeId, serviceDate: row.date } } });
    const capacity = row.date < localDate() && snapshot?.capacity ? snapshot.capacity : run?.vehicle?.capacity ?? null;
    occupancyRows.push([row.date, row.name, row.time, capacity, row.predicted, row.boarded, suspended(row.routeId, row.date) ? "Transporte suspenso" : capacity ? row.predicted > capacity ? "Excedida" : "Dentro da capacidade" : "Sem veículo"]);
  }
  return [
    { name: "Viagens", columns: ["Data", "Sentido", "Horário", "Rota", "Aluno", "Instituição", "Situação"], rows: trips.map((trip) => [...base(trip), trip.user.institution ?? "", trip.boarding ? "Embarcou" : `${trip.routeId && suspended(trip.routeId, trip.serviceDate) ? "Transporte suspenso / " : ""}${label(trip.status)}`]) },
    { name: "Previstos", columns: ["Data", "Sentido", "Horário", "Rota", "Aluno"], rows: trips.filter((trip) => trip.status !== "canceled").map(base) },
    { name: "Embarques", columns: ["Data", "Sentido", "Horário", "Rota", "Aluno", "Registro", "Motorista", "Método", "Justificativa"], rows: trips.filter((trip) => trip.boarding).map((trip) => [...base(trip), dateTime(trip.boarding.createdAt), trip.boarding.recordedBy.nome, trip.boarding.method === "qr" ? "QR Code" : "Manual", trip.boarding.justification ?? ""]) },
    { name: "Ausências", columns: ["Data", "Sentido", "Horário", "Rota", "Aluno", "Situação", "Motivo"], rows: trips.filter((trip) => ["absent", "canceled"].includes(trip.status)).map((trip) => [...base(trip), label(trip.status), reasons[trip.changeReason] ?? "Atualização da viagem"]) },
    { name: "Lotação", columns: ["Data", "Rota", "Horário", "Capacidade", "Previstos", "Embarcaram", "Situação"], rows: occupancyRows },
    { name: "Matrícula", columns: ["Período", "Aluno", "Início", "Prazo", "Situação"], rows: periods.map((item) => [item.period.name, item.user.nome, item.period.startsOn, item.period.dueOn, label(item.status)]) },
    { name: "Transferências", columns: ["Aluno", "Origem", "Destino", "Solicitada em", "Situação", "Analisada em"], rows: requests.filter((item) => item.kind === "transfer").map((item) => [item.user.nome, cityName(item.cityId), cityName(item.targetCityId), dateTime(item.createdAt), label(item.status), dateTime(item.reviewedAt)]) },
    { name: "Parcerias", columns: ["Solicitante", "Parceiro", "Situação", "Início", "Fim do período", "Renovação", "Rotas disponibilizadas"], rows: agreements.map((item) => [item.requesterCity.name, item.partnerCity.name, label(item.status), dateTime(item.startsAt), dateTime(item.endsAt), item.autoRenew ? "Automática" : "Manual", item.shares.filter((share) => share.route.cityId === cityId).map((share) => share.route.name).join(", ")]) },
    { name: "Manutenção", columns: ["Veículo", "Título", "Gravidade", "Situação", "Aberto por", "Data", "Resolução"], rows: tickets.map((item) => [item.vehicle.plate, item.title, label(item.severity), label(item.status), item.openedBy.nome, dateTime(item.createdAt), item.resolution ?? ""]) },
  ];
}

export async function reportExcel(sections: Section[], from: string, to: string) {
  const workbook = new ExcelJS.Workbook(); workbook.creator = "Sistema OesteGoU"; workbook.created = new Date();
  for (const section of sections) {
    const sheet = workbook.addWorksheet(section.name);
    sheet.addRow([`OesteGoU — ${section.name}`]); sheet.addRow([`Período: ${from} a ${to}`]); sheet.addRow(section.columns);
    for (const row of section.rows) sheet.addRow(row.map((value) => value ?? ""));
    sheet.getRow(1).font = { bold: true, size: 16, color: { argb: "FF126B56" } };
    sheet.getRow(3).font = { bold: true, color: { argb: "FFFFFFFF" } };
    sheet.getRow(3).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF126B56" } };
    sheet.columns.forEach((column, index) => { column.width = Math.max(18, Math.min(48, section.columns[index]?.length + 12 || 20)); column.alignment = { vertical: "top", wrapText: true }; });
    sheet.views = [{ state: "frozen", ySplit: 3 }]; sheet.autoFilter = { from: { row: 3, column: 1 }, to: { row: Math.max(3, section.rows.length + 3), column: section.columns.length } };
  }
  return Buffer.from(await workbook.xlsx.writeBuffer());
}

export async function reportPdf(sections: Section[], from: string, to: string) {
  const doc = new PDFDocument({ size: "A4", layout: "landscape", margin: 32, bufferPages: true, autoFirstPage: false, info: { Title: "Relatórios OesteGoU", Author: "Sistema OesteGoU" } });
  const chunks: Buffer[] = []; doc.on("data", (chunk) => chunks.push(chunk));
  const finished = new Promise<Buffer>((resolve, reject) => { doc.on("end", () => resolve(Buffer.concat(chunks))); doc.on("error", reject); });
  for (const section of sections) {
    const width = 778 / section.columns.length;
    const heading = () => {
      doc.addPage(); doc.font("Helvetica-Bold").fontSize(18).fillColor("#126b56").text(`OesteGoU | ${section.name}`, 32, 28);
      doc.font("Helvetica").fontSize(9).fillColor("#333333").text(`Período: ${from} a ${to} | Emitido: ${dateTime(new Date())}`, 32, 54);
      doc.rect(32, 76, 778, 30).fill("#126b56");
      section.columns.forEach((column, index) => doc.font("Helvetica-Bold").fontSize(8).fillColor("white").text(column, 36 + index * width, 83, { width: width - 8, height: 20 }));
      doc.y = 110;
    };
    heading();
    if (!section.rows.length) doc.font("Helvetica").fontSize(10).fillColor("#555555").text("Nenhum registro no período.", 36, 124);
    for (const row of section.rows) {
      let remaining = row.map((cell) => String(cell ?? ""));
      let first = true;
      while (first || remaining.some(Boolean)) {
        first = false; doc.font("Helvetica").fontSize(8);
        const cells = remaining.map((value) => {
          if (doc.heightOfString(value, { width: width - 8 }) <= 390) return value;
          let low = 1; let high = value.length;
          while (low < high) { const middle = Math.ceil((low + high) / 2); if (doc.heightOfString(value.slice(0, middle), { width: width - 8 }) <= 390) low = middle; else high = middle - 1; }
          return value.slice(0, low);
        });
        const height = Math.max(26, ...cells.map((cell) => doc.heightOfString(cell, { width: width - 8 }) + 12));
        if (doc.y + height > 532) heading();
        const y = doc.y;
        doc.rect(32, y, 778, height).fillAndStroke("#f4f7f6", "#d9e3df");
        cells.forEach((cell, index) => doc.font("Helvetica").fontSize(8).fillColor("#202d28").text(cell, 36 + index * width, y + 6, { width: width - 8 }));
        doc.y = y + height + 2;
        remaining = remaining.map((value, index) => value.slice(cells[index].length));
      }
    }
  }
  const pages = doc.bufferedPageRange();
  for (let index = pages.start; index < pages.start + pages.count; index++) { doc.switchToPage(index); doc.fontSize(8).fillColor("#555555").text(`OesteGoU | ${index + 1}/${pages.count}`, 32, 548, { width: 778, align: "right", lineBreak: false }); }
  doc.end(); return finished;
}

export const exportReport = operationHandler(async (req, res) => {
  const from = req.query.from ?? localDate(); const to = req.query.to ?? localDate();
  if (!validDate(from) || !validDate(to) || to < from || new Date(to).getTime() - new Date(from).getTime() > 366 * 86400000) throw new Error("Selecione um período válido de até um ano");
  const sections = await collectReport(req.user.cityId, from, to);
  if (!req.query.format) return res.json(sections.map((section) => ({ name: section.name, count: section.rows.length })));
  if (!["pdf", "xlsx"].includes(String(req.query.format))) throw new Error("Formato inválido");
  const excel = req.query.format === "xlsx";
  const buffer = excel ? await reportExcel(sections, from, to) : await reportPdf(sections, from, to);
  await createAuditLog({ userId: req.user.id, cityId: req.user.cityId, action: "view", entity: "Report", description: "Relatório municipal exportado", metadata: { from, to, format: req.query.format }, ...getRequestAuditData(req, res) });
  res.set({ "Content-Type": excel ? "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" : "application/pdf", "Content-Disposition": `attachment; filename="OesteGoU-${from}-${to}.${excel ? "xlsx" : "pdf"}"`, "Cache-Control": "no-store" }); return res.send(buffer);
});

export const municipalAudit = operationHandler(async (req, res) => {
  const page = Math.max(1, Number(req.query.page) || 1); const take = 30;
  const action = typeof req.query.action === "string" && ["create", "update", "delete", "approve", "reject", "cancel", "access", "view", "error", "login", "logout"].includes(req.query.action) ? req.query.action as any : undefined;
  const where = { cityId: req.user.cityId, ...(action ? { action } : {}) };
  const [data, total] = await Promise.all([prisma.auditLog.findMany({ where, include: { user: { select: { nome: true } } }, orderBy: { createdAt: "desc" }, skip: (page - 1) * take, take }), prisma.auditLog.count({ where })]);
  return res.json({ data, page, total, totalPages: Math.max(1, Math.ceil(total / take)) });
});
