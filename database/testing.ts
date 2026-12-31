import { randomUUID } from "node:crypto";
import path from "node:path";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Client } from "pg";
import { createDatabase, isLocalDatabase } from "./client.ts";
import { seedDevelopment } from "./seeds/development.ts";
import { seedReference } from "./seeds/reference.ts";

export { devIds } from "./seeds/development.ts";

const here = import.meta.dirname;
const packageRoot = path.basename(here) === "dist" ? path.dirname(here) : here;

/**
 * Creates a migrated and seeded throwaway database on the local server. It
 * ignores DATABASE_URL, so tests can never touch a configured database.
 */
export async function createTestDatabase() {
  const serverUrl =
    process.env.TEST_DATABASE_URL ?? "postgres://postgres:postgres@127.0.0.1:54329/postgres";
  if (!isLocalDatabase(serverUrl)) throw new Error("Tests run only against a local database");

  const name = `mschools_test_${randomUUID().replaceAll("-", "")}`;
  const url = new URL(serverUrl);
  url.pathname = `/${name}`;
  const apiUrl = new URL(url);
  apiUrl.searchParams.set("options", "-c role=mschools_api");

  const server = new Client({ connectionString: serverUrl });
  await server.connect();
  await server.query(`create database ${name}`);
  const owner = createDatabase(url.href);
  const api = createDatabase(apiUrl.href);

  const close = async () => {
    await Promise.all([owner.close(), api.close()]);
    await server.query(`drop database if exists ${name} with (force)`);
    await server.end();
  };

  try {
    // Roles are shared by the whole server, so parallel test runs take turns.
    await server.query("select pg_advisory_lock(815)");
    // Stand-ins for the client roles that Supabase provides.
    for (const role of ["anon", "authenticated"]) {
      await server.query(
        `do $$ begin create role ${role} nologin; exception when duplicate_object then null; end $$`,
      );
    }
    await migrate(owner.db, { migrationsFolder: path.join(packageRoot, "migrations") });
    await server.query("select pg_advisory_unlock(815)");
    await seedReference(owner.db);
    await seedDevelopment(owner.db);
  } catch (error) {
    await close();
    throw error;
  }

  return {
    url: url.href,
    /** Address that connects as mschools_api, for starting a real backend. */
    apiUrl: apiUrl.href,
    /** Connected as the owner, for arranging test data. */
    db: owner.db,
    /** Connected as mschools_api, the role the backend uses. */
    apiDb: api.db,
    close,
  };
}

export type TestDatabase = Awaited<ReturnType<typeof createTestDatabase>>;
