import { sql } from "drizzle-orm";
import { withOwnerDatabase } from "./connection.ts";

// Gives the backend's restricted role the password that DATABASE_URL uses.
const runtime = new URL(process.env.DATABASE_URL || "invalid:");
const user = decodeURIComponent(runtime.username);
const password = decodeURIComponent(runtime.password);

// Supabase's pooler adds the project reference: mschools_api.<project>
if (user.split(".")[0] !== "mschools_api" || !password) {
  throw new Error("DATABASE_URL must use the mschools_api user and include a password");
}

await withOwnerDatabase(async (db) => {
  const { rows } = await db.execute<{ statement: string }>(
    sql`select format('alter role mschools_api login password %L', ${password}::text) as statement`,
  );
  await db.execute(sql.raw(rows[0]!.statement));
  console.log("mschools_api can now sign in with the password from DATABASE_URL");
});
