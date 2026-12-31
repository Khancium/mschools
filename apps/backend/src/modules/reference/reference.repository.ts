import { type Database, languages, specializations } from "@mschools/database";
import { and, asc, eq } from "drizzle-orm";
import { AppError } from "../../utils/errors.js";

export const listLanguages = (db: Database) =>
  db
    .select({ code: languages.code, name: languages.name })
    .from(languages)
    .where(eq(languages.isActive, true))
    .orderBy(asc(languages.name));

export const listSpecializations = (db: Database) =>
  db
    .select({ id: specializations.id, name: specializations.name })
    .from(specializations)
    .where(eq(specializations.isActive, true))
    .orderBy(asc(specializations.name));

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
