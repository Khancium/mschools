import { existsSync } from "node:fs";
import { defineConfig } from "drizzle-kit";

// Variables that are already set take precedence over the file.
if (existsSync("../.env")) process.loadEnvFile("../.env");

export default defineConfig({
  dialect: "postgresql",
  schema: "./schema/index.ts",
  out: "./migrations",
  dbCredentials: { url: process.env.DATABASE_DIRECT_URL ?? "" },
  strict: true,
});
