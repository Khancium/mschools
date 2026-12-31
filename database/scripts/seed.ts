import { isLocalDatabase } from "../client.ts";
import { seedDevelopment } from "../seeds/development.ts";
import { seedReference } from "../seeds/reference.ts";
import { withOwnerDatabase } from "./connection.ts";

const includeDevelopment = process.argv.includes("--dev");

await withOwnerDatabase(async (db, url) => {
  if (includeDevelopment && !isLocalDatabase(url)) {
    throw new Error("Development seeds run only against a local database");
  }
  await seedReference(db);
  if (includeDevelopment) await seedDevelopment(db);
  console.log(
    includeDevelopment ? "Reference and development data seeded" : "Reference data seeded",
  );
});
