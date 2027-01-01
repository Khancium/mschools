import path from "node:path";
import { countRows, restore } from "./backup-tools.ts";

// pnpm runs this in the database folder, and the path is relative to where the user is.
const argument = process.argv[2];
if (!argument) throw new Error("Usage: pnpm db:restore <backup file>");
const file = path.resolve(process.env.INIT_CWD ?? ".", argument);

const url = process.env.DATABASE_DIRECT_URL;
if (!url) throw new Error("DATABASE_DIRECT_URL is not set");

console.log(`Restoring into ${new URL(url).host}`);
await restore(file, url);
console.table(await countRows(url));
