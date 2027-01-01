import { mkdir, stat } from "node:fs/promises";
import path from "node:path";
import { dump } from "./backup-tools.ts";

const url = process.env.DATABASE_DIRECT_URL;
if (!url) throw new Error("DATABASE_DIRECT_URL is not set");

const folder = path.resolve(import.meta.dirname, "../../backups");
await mkdir(folder, { recursive: true });
const time = new Date().toISOString().slice(0, 19).replaceAll(":", "-");
const file = path.join(folder, `mschools-${time}.dump`);
await dump(url, file);
console.log(`Saved ${file} (${Math.ceil((await stat(file)).size / 1024)} KB)`);
console.log(
  "It contains personal data. Store it encrypted, and check it with pnpm db:backup:check",
);
