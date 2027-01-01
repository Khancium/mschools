import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { Client } from "pg";
import { afterAll, beforeAll, expect, it } from "vitest";
import { checkBackup, countRows, dump, restore } from "../scripts/backup-tools.ts";
import { createTestDatabase, type TestDatabase } from "../testing.ts";

let database: TestDatabase;
let folder: string;
beforeAll(async () => {
  database = await createTestDatabase();
  folder = await mkdtemp(path.join(tmpdir(), "mschools-backup-"));
}, 60_000);
afterAll(async () => {
  await database.close();
  await rm(folder, { recursive: true });
});

it("restores everything that was backed up, including the access rules", async () => {
  const file = path.join(folder, "full.dump");
  await dump(database.url, file);
  await expect(dump(database.url, file)).rejects.toThrow(/EEXIST/);
  const original = await countRows(database.url);
  expect(original["public.users"]).toBeGreaterThan(0);
  expect(original["drizzle.__drizzle_migrations"]).toBeGreaterThan(0);
  expect(await checkBackup(file)).toEqual(original);

  await expect(restore(file, database.url)).rejects.toThrow(/not empty/);

  const server = new Client({ connectionString: database.url });
  await server.connect();
  const name = `mschools_test_restore_${Date.now()}`;
  const url = new URL(database.url);
  url.pathname = `/${name}`;
  const rules = async (address: string) => {
    const client = new Client({ connectionString: address });
    await client.connect();
    const { rows } = await client.query(`
      select relname, relrowsecurity,
        (select count(*)::int from pg_policy where polrelid = c.oid) as policies,
        (select count(*)::int from pg_constraint where conrelid = c.oid) as constraints,
        (select count(*)::int from pg_trigger where tgrelid = c.oid) as triggers,
        array(select p from unnest(array['select', 'insert', 'update', 'delete']) p
          where has_table_privilege('mschools_api', c.oid, p)) as backend,
        has_table_privilege('anon', c.oid, 'select') as visitors
      from pg_class c where relnamespace = 'public'::regnamespace and relkind = 'r' order by 1`);
    await client.end();
    return rows;
  };
  try {
    await server.query(`create database ${name}`);
    await restore(file, url.href);
    expect(await rules(url.href)).toEqual(await rules(database.url));
  } finally {
    await server.query(`drop database if exists ${name} with (force)`);
    await server.end();
  }
}, 120_000);

it("fails on a damaged file", async () => {
  const file = path.join(folder, "damaged.dump");
  await writeFile(file, "not a backup");
  await expect(checkBackup(file)).rejects.toThrow();
}, 60_000);
