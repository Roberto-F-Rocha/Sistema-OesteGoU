import "dotenv/config";
import { defineConfig } from "prisma/config";

// Explicit opt-in only. DATABASE_URL must point to the intended PostgreSQL database.
export default defineConfig({
  schema: "prisma/schema.postgresql.prisma",
  migrations: { path: "prisma/migrations" },
});
