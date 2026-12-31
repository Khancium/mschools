import {
  type Database,
  permissions,
  rolePermissions,
  type Transaction,
  userRoles,
  users,
} from "@mschools/database";
import { and, asc, eq, inArray, or, sql } from "drizzle-orm";

export async function findAccount(db: Database | Transaction, userId: string) {
  const [user] = await db
    .select({ id: users.id, email: users.email, status: users.status })
    .from(users)
    .where(eq(users.id, userId));
  if (!user) return undefined;

  const roleRows = await db
    .select({ role: userRoles.role })
    .from(userRoles)
    .where(eq(userRoles.userId, userId))
    .orderBy(asc(userRoles.role));
  const roles = roleRows.map(({ role }) => role);
  if (roles.length === 0) return { ...user, roles, permissions: [] };

  // A super_admin_only permission counts only through SUPER_ADMIN, even if it
  // was mapped to another role by mistake.
  const permissionRows = await db
    .selectDistinct({ key: permissions.key })
    .from(rolePermissions)
    .innerJoin(permissions, eq(permissions.key, rolePermissions.permissionKey))
    .where(
      and(
        inArray(rolePermissions.role, roles),
        or(eq(rolePermissions.role, "SUPER_ADMIN"), sql`not ${permissions.superAdminOnly}`),
      ),
    )
    .orderBy(asc(permissions.key));
  return { ...user, roles, permissions: permissionRows.map(({ key }) => key) };
}

export type Account = NonNullable<Awaited<ReturnType<typeof findAccount>>>;
