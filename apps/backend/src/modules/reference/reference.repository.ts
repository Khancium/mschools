import { type Database, languages, serviceCategories, specializations } from "@mschools/database";
import { and, asc, eq } from "drizzle-orm";
import { AppError } from "../../utils/errors.js";

export const listLanguages = (db: Database) =>
  db
    .select({ code: languages.code, name: languages.name })
    .from(languages)
    .where(eq(languages.isActive, true))
    .orderBy(asc(languages.name));

const listLookup = (db: Database, table: typeof specializations | typeof serviceCategories) =>
  db
    .select({ id: table.id, name: table.name })
    .from(table)
    .where(eq(table.isActive, true))
    .orderBy(asc(table.name));

export const listSpecializations = (db: Database) => listLookup(db, specializations);
export const listServiceCategories = (db: Database) => listLookup(db, serviceCategories);

export async function assertLanguage(db: Database, code: string) {
  const found = await db.$count(
    languages,
    and(eq(languages.code, code), eq(languages.isActive, true)),
  );
  if (found === 0) {
    throw new AppError(400, "VALIDATION_ERROR", "The request is invalid", [
      { location: "body", path: "/preferredLanguage", message: "Choose a supported language" },
    ]);
  }
}
