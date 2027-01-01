import { spawn } from "node:child_process";
import { createReadStream, createWriteStream } from "node:fs";
import { rm } from "node:fs/promises";
import { pipeline } from "node:stream/promises";
import { Client } from "pg";
import { isLocalDatabase } from "../client.ts";

// The same major version as the server, without an installation on this computer.
const IMAGE = "postgres:17";

/** Starts a PostgreSQL tool in a container. The password is not on the command line. */
function runTool(url: string | null, command: string[]) {
  const args = ["run", "--rm", "--interactive"];
  const env: NodeJS.ProcessEnv = { ...process.env };
  if (url) {
    const { hostname, port, username, password, pathname, searchParams } = new URL(url);
    const local = isLocalDatabase(url);
    const settings = {
      // Docker Desktop has its own name for this computer. Linux shares the network.
      PGHOST: local && process.platform !== "linux" ? "host.docker.internal" : hostname,
      PGPORT: port || "5432",
      PGUSER: decodeURIComponent(username),
      PGPASSWORD: decodeURIComponent(password),
      PGDATABASE: pathname.slice(1),
      PGSSLMODE: local ? "disable" : (searchParams.get("sslmode") ?? "require"),
    };
    Object.assign(env, settings);
    for (const name of Object.keys(settings)) args.push("--env", name);
    if (local && process.platform === "linux") args.push("--network", "host");
  }
  const child = spawn("docker", [...args, IMAGE, ...command], {
    env,
    stdio: ["pipe", "pipe", "inherit"],
  });
  const done = new Promise<void>((resolve, reject) => {
    child.once("error", reject);
    child.once("close", (code) =>
      code === 0 ? resolve() : reject(new Error(`${command[0]} failed with code ${code}`)),
    );
  });
  // Handled where it is awaited. A failed stream can come first.
  done.catch(() => {});
  return { child, done };
}

/** Writes the tables, data and migration history. Accounts in Supabase Auth are not included. */
export async function dump(url: string, file: string) {
  const output = createWriteStream(file, { flags: "wx", mode: 0o600 });
  const { child, done } = runTool(url, [
    "pg_dump",
    "--format=custom",
    "--no-owner",
    "--schema=public",
    "--schema=drizzle",
  ]);
  child.stdin.end();
  try {
    await pipeline(child.stdout, output);
    await done;
  } catch (error) {
    // Half a backup must not look like a backup. A file that existed before stays.
    if ((error as NodeJS.ErrnoException).code !== "EEXIST") await rm(file, { force: true });
    throw error;
  }
}

/** Fills a database that has no mschools tables yet. Everything or nothing is restored. */
export async function restore(file: string, url: string) {
  const client = new Client({ connectionString: url });
  await client.connect();
  try {
    const { rows } = await client.query(
      "select 1 from pg_tables where schemaname in ('public', 'drizzle') limit 1",
    );
    if (rows.length > 0) throw new Error("The database is not empty, so nothing was restored");
    // What a backup of single schemas leaves out. The same as in the first migrations.
    await client.query(`
      create schema if not exists extensions;
      create extension if not exists btree_gist with schema extensions;
      do $$
      declare client_role text;
      begin
        if not exists (select from pg_roles where rolname = 'mschools_api') then
          create role mschools_api nologin;
        end if;
        foreach client_role in array array['anon', 'authenticated'] loop
          if exists (select from pg_roles where rolname = client_role) then
            execute format('alter default privileges in schema public revoke all on tables from %I', client_role);
            execute format('alter default privileges in schema public revoke all on sequences from %I', client_role);
          end if;
        end loop;
      end $$;
    `);
  } finally {
    await client.end();
  }

  // The list leaves out what every database has, and settings that belong to Supabase's own roles.
  const script = [
    "cat > /tmp/backup",
    "pg_restore --list /tmp/backup | grep -vE ' (SCHEMA - public|COMMENT - SCHEMA public|DEFAULT ACL) ' > /tmp/list",
    'pg_restore --use-list=/tmp/list --no-owner --exit-on-error --single-transaction --dbname="$PGDATABASE" /tmp/backup',
  ].join(" && ");
  const { child, done } = runTool(url, ["sh", "-c", script]);
  child.stdout.resume();
  await pipeline(createReadStream(file), child.stdin);
  await done;
}

/** Restores into a temporary database on the local server and returns the rows of each table. */
export async function checkBackup(file: string) {
  const serverUrl =
    process.env.TEST_DATABASE_URL ?? "postgres://postgres:postgres@127.0.0.1:54329/postgres";
  if (!isLocalDatabase(serverUrl)) throw new Error("Backups are checked on a local server only");
  const name = `mschools_backup_check_${Date.now()}`;
  const url = new URL(serverUrl);
  url.pathname = `/${name}`;
  const server = new Client({ connectionString: serverUrl });
  await server.connect();
  try {
    await server.query(`create database ${name}`);
    await restore(file, url.href);
    return await countRows(url.href);
  } finally {
    await server.query(`drop database if exists ${name} with (force)`);
    await server.end();
  }
}

export async function countRows(url: string) {
  const client = new Client({ connectionString: url });
  await client.connect();
  try {
    const { rows } = await client.query<{ name: string; count: number }>(`
      select format('%I.%I', schemaname, tablename) as name,
        (xpath('/row/c/text()', query_to_xml(
          format('select count(*) as c from %I.%I', schemaname, tablename), false, true, ''
        )))[1]::text::int as count
      from pg_tables where schemaname in ('public', 'drizzle') order by 1
    `);
    return Object.fromEntries(rows.map(({ name, count }) => [name, count]));
  } finally {
    await client.end();
  }
}
