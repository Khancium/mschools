import { createDatabase } from "../client.ts";
import { seedDevelopment } from "../seeds/development.ts";
import { seedReference } from "../seeds/reference.ts";

const url = process.env.DATABASE_DIRECT_URL;
if (!url) throw new Error("DATABASE_DIRECT_URL is not set");

const includeDevelopment = process.argv.includes("--dev");
if (includeDevelopment && !["localhost", "127.0.0.1"].includes(new URL(url).hostname)) {
  throw new Error("Development seeds run only against a local database");
}

const { db, close } = createDatabase(url);
try {
  await seedReference(db);
  if (includeDevelopment) await seedDevelopment(db);
  console.log(
    includeDevelopment ? "Reference and development data seeded" : "Reference data seeded",
  );
} finally {
  await close();
}
