// Runs one command with the values of .env.production, so .env can stay local.
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";

const COMMANDS = [
  "db:migrate",
  "db:seed",
  "db:api-login",
  "db:backup",
  "db:restore",
  "db:grant-super-admin",
  "storage:setup",
];
const NEEDED = ["DATABASE_URL", "DATABASE_DIRECT_URL", "SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY"];

function stop(message) {
  console.error(message);
  process.exit(1);
}

const [command = "", ...args] = process.argv.slice(2);
if (!COMMANDS.includes(command)) {
  stop(`Usage: pnpm production <command>, with one of: ${COMMANDS.join(", ")}`);
}
const file = path.resolve(import.meta.dirname, "../.env.production");
if (!existsSync(file)) stop("Create .env.production first. See docs/DEPLOYMENT.md");
// Without this, a missing value would silently come from the local .env.
for (const name of NEEDED) delete process.env[name];
process.loadEnvFile(file);
const missing = NEEDED.filter((name) => !process.env[name]);
if (missing.length > 0) stop(`Missing in .env.production: ${missing.join(", ")}`);

console.log(`Production: ${command} on ${new URL(process.env.DATABASE_DIRECT_URL).host}`);
// pnpm passes its own location, which also works on Windows without a shell.
const pnpm = process.env.npm_execpath ?? "pnpm";
const [program, first] = /\.[cm]?js$/.test(pnpm) ? [process.execPath, [pnpm]] : [pnpm, []];
const { status, error } = spawnSync(program, [...first, command, ...args], { stdio: "inherit" });
if (error) stop(error.message);
process.exit(status ?? 1);
