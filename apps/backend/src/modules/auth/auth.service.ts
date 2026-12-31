import { type Database, userProfiles, userRoles, users } from "@mschools/database";
import type { RegisterAccountInput } from "@mschools/validation";
import { AppError } from "../../utils/errors.js";
import { accountRegistered } from "../notifications/events.js";
import { assertLanguage } from "../reference/reference.repository.js";
import { type Account, findAccount } from "./auth.repository.js";
import type { Identity } from "./token-verifier.js";

/** Creates the mschools account for a signed-in identity. It always starts as USER. */
export async function registerAccount(
  db: Database,
  identity: Identity,
  input: RegisterAccountInput,
): Promise<Account> {
  const { userId, email } = identity;
  if (!email) throw new AppError(400, "EMAIL_REQUIRED", "Your sign-in method must have an email");
  await assertLanguage(db, input.preferredLanguage);

  return db.transaction(async (tx) => {
    const created = await tx
      .insert(users)
      .values({ id: userId, email })
      .onConflictDoNothing({ target: users.id })
      .returning({ id: users.id });
    if (created.length === 0) {
      throw new AppError(409, "ALREADY_REGISTERED", "This account is already registered");
    }
    await tx.insert(userProfiles).values({ userId, ...input });
    await tx.insert(userRoles).values({ userId, role: "USER" });
    await accountRegistered(tx, userId);
    return (await findAccount(tx, userId))!;
  });
}
