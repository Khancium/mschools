import { createDatabase } from "../client.ts";

/** Runs with the owner connection, then closes it. */
export async function withOwnerDatabase(
  run: (db: ReturnType<typeof createDatabase>["db"], url: string) => Promise<void>,
) {
  const url = process.env.DATABASE_DIRECT_URL;
  if (!url) throw new Error("DATABASE_DIRECT_URL is not set");
  const { db, close } = createDatabase(url);
  try {
    await run(db, url);
  } finally {
    await close();
  }
}
