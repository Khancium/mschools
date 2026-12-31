import { and, eq, sql } from "drizzle-orm";
import { auditLogs, userRoles, users } from "../schema/index.ts";
import { withOwnerDatabase } from "./connection.ts";

// One-off bootstrap for the first superadmin. Later grants go through the API.
const email = process.argv[2];
if (!email) throw new Error("Usage: pnpm db:grant-super-admin <email of a registered account>");

await withOwnerDatabase((db) =>
  db.transaction(async (tx) => {
    // Serialises concurrent runs, so only one can be first.
    await tx.execute(sql`lock table ${userRoles} in share row exclusive mode`);
    const existing = await tx.$count(userRoles, eq(userRoles.role, "SUPER_ADMIN"));
    if (existing > 0) throw new Error("A superadmin already exists. Use the application instead");

    const [user] = await tx
      .select({ id: users.id })
      .from(users)
      .where(and(eq(sql`lower(${users.email})`, email.toLowerCase()), eq(users.status, "ACTIVE")));
    if (!user) throw new Error("No active account has this email");

    await tx.insert(userRoles).values({ userId: user.id, role: "SUPER_ADMIN" });
    await tx.insert(auditLogs).values({
      actorRoles: [],
      action: "role.grant",
      resourceType: "user",
      resourceId: user.id,
      isSensitive: true,
      metadata: { role: "SUPER_ADMIN", source: "bootstrap script" },
    });
    console.log("SUPER_ADMIN granted");
  }),
);
