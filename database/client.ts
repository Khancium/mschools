import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema/index.ts";

const LOCAL_HOSTS = ["localhost", "127.0.0.1", "[::1]"];

export const isLocalDatabase = (connectionString: string) =>
  LOCAL_HOSTS.includes(new URL(connectionString).hostname);

/** Refuses to send credentials or data over an unencrypted remote connection. */
export function createDatabase(connectionString: string) {
  const sslMode = new URL(connectionString).searchParams.get("sslmode");
  if (!isLocalDatabase(connectionString) && !["require", "verify-full"].includes(sslMode ?? "")) {
    throw new Error("A remote database connection string must set sslmode. See .env.example");
  }
  const pool = new Pool({
    connectionString,
    // Supabase limits the connections of a project, so each process uses few.
    max: 10,
    // Fail instead of waiting forever for a database that is down or overloaded.
    connectionTimeoutMillis: 10_000,
    statement_timeout: 30_000,
    idle_in_transaction_session_timeout: 60_000,
  });
  // An idle connection can drop at any time. The pool replaces it.
  pool.on("error", (error) => console.error("Idle database connection failed:", error.message));
  return { db: drizzle(pool, { schema }), close: () => pool.end() };
}

export type Database = ReturnType<typeof createDatabase>["db"];
export type Transaction = Parameters<Parameters<Database["transaction"]>[0]>[0];
