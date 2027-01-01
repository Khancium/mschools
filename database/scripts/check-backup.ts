import path from "node:path";
import { checkBackup } from "./backup-tools.ts";

// pnpm runs this in the database folder, and the path is relative to where the user is.
const argument = process.argv[2];
if (!argument) throw new Error("Usage: pnpm db:backup:check <backup file>");
const file = path.resolve(process.env.INIT_CWD ?? ".", argument);

console.table(await checkBackup(file));
console.log("The backup can be restored. The temporary database was removed");
