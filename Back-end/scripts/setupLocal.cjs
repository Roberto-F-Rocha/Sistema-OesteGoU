const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const dotenv = require("dotenv");
const webpush = require("web-push");

const backend = path.resolve(__dirname, "..");
const envPath = path.join(backend, ".env");
const existing = fs.existsSync(envPath) ? dotenv.parse(fs.readFileSync(envPath)) : {};
if (existing.DATABASE_URL && existing.DATABASE_URL !== "file:./dev.db") {
  throw new Error("DATABASE_URL existente difere do SQLite local; configuração preservada.");
}

const values = { ...existing, DATABASE_URL: "file:./dev.db" };
values.JWT_ACCESS_SECRET ||= crypto.randomBytes(64).toString("hex");
values.JWT_REFRESH_SECRET ||= crypto.randomBytes(64).toString("hex");
if (!values.VAPID_PUBLIC_KEY && !values.VAPID_PRIVATE_KEY) {
  const keys = webpush.generateVAPIDKeys();
  values.VAPID_PUBLIC_KEY = keys.publicKey;
  values.VAPID_PRIVATE_KEY = keys.privateKey;
}
if (!values.VAPID_PUBLIC_KEY || !values.VAPID_PRIVATE_KEY) {
  throw new Error("Par VAPID incompleto; configuração preservada.");
}
values.NODE_ENV = "development";
values.PORT = "3001";
values.FRONTEND_URL = "http://localhost:8080";
values.FRONTEND_URLS = "http://localhost:8080,http://127.0.0.1:8080";
fs.writeFileSync(envPath, Object.entries(values).map(([key, value]) => `${key}=${JSON.stringify(value)}`).join("\n") + "\n", { mode: 0o600 });

const frontendEnv = path.resolve(backend, "../Front-end/.env.local");
const frontend = fs.existsSync(frontendEnv) ? dotenv.parse(fs.readFileSync(frontendEnv)) : {};
Object.assign(frontend, {
  VITE_API_URL: "http://localhost:3001",
  VITE_SOCKET_URL: "http://localhost:3001",
  VITE_VAPID_PUBLIC_KEY: values.VAPID_PUBLIC_KEY,
});
fs.writeFileSync(frontendEnv, Object.entries(frontend).map(([key, value]) => `${key}=${JSON.stringify(value)}`).join("\n") + "\n");

// Prisma's Windows schema engine may fail to create an absent SQLite file.
// Initialize only a new file; never modify an existing database here.
const databasePath = path.join(backend, "prisma/dev.db");
if (!fs.existsSync(databasePath)) {
  const { DatabaseSync } = require("node:sqlite");
  const database = new DatabaseSync(databasePath);
  database.exec("PRAGMA user_version = 0");
  database.close();
}
console.log("Ambiente local configurado; segredos preservados em Back-end/.env.");
