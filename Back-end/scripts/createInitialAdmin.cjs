const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const bcrypt = require("bcryptjs");
const { PrismaClient } = require("@prisma/client");
require("dotenv").config({ path: path.resolve(__dirname, "../.env"), quiet: true });

async function main() {
  const [cityArg, emailArg, ...nameParts] = process.argv.slice(2);
  if (cityArg === "--help" || !cityArg || !emailArg || !nameParts.length) {
    console.log('Uso: npm.cmd run admin:init -- ID_DA_CIDADE email@exemplo.com "Nome do responsável"');
    console.log("Somente o primeiro administrador local. Credenciais salvas em .initial-admin.local.json, ignorado pelo Git; nunca são impressas.");
    return;
  }
  if (process.env.DATABASE_URL !== "file:./dev.db") throw new Error("Este comando é exclusivo do SQLite local padrão.");
  const cityId = Number(cityArg); const email = emailArg.trim().toLowerCase(); const nome = nameParts.join(" ").trim();
  if (!Number.isInteger(cityId) || cityId < 1 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || nome.length < 3) throw new Error("Informe cidade, e-mail e nome válidos.");
  const output = path.resolve(__dirname, "../.initial-admin.local.json");
  if (fs.existsSync(output)) throw new Error("O arquivo privado de acesso inicial já existe; confira-o antes de continuar.");
  const prisma = new PrismaClient({ datasources: { db: { url: `file:${path.resolve(__dirname, "../prisma/dev.db").replaceAll("\\", "/")}` } } });
  try {
    const temporaryPassword = crypto.randomBytes(24).toString("base64url");
    const senha = await bcrypt.hash(temporaryPassword, 12);
    await prisma.$transaction(async (tx) => {
      if (await tx.user.count({ where: { role: "admin" } })) throw new Error("Já existe administrador. Cadastre outros responsáveis pelo painel.");
      if (!await tx.city.findUnique({ where: { id: cityId } })) throw new Error("Cidade não encontrada.");
      await tx.user.create({ data: { nome, email, senha, cityId, role: "admin", mustChangePassword: true, status: "active" } });
      fs.writeFileSync(output, JSON.stringify({ email, temporaryPassword }, null, 2), { flag: "wx", mode: 0o600 });
    });
    console.log("Primeiro administrador criado. Abra Back-end/.initial-admin.local.json localmente e altere a senha no primeiro acesso.");
  } finally { await prisma.$disconnect(); }
}
main().catch(() => { console.error("Não foi possível provisionar. Confira os argumentos, a cidade, a ausência de administrador e de arquivo de credenciais existente."); process.exitCode = 1; });
