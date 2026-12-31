import type { AccountStatus, AdminRole, Role } from "@mschools/constants";
import { type Database, type Transaction, userRoles, users } from "@mschools/database";
import type { UserDetail } from "@mschools/types";
import { and, eq, sql } from "drizzle-orm";
import type { FastifyRequest } from "fastify";
import { currentAccount } from "../../middleware/authenticate.js";
import { recordAudit } from "../../services/audit.js";
import { AppError, forbidden, notFound } from "../../utils/errors.js";
import { type Account, findAccount } from "../auth/auth.repository.js";
import { accountReactivated, accountSuspended, adminRoleChanged } from "../notifications/events.js";
import { findUserDetail, lockAccount } from "./users.repository.js";

const ACCOUNT_CHANGE_LOCK = 816;

/** The permission needed to act on an account depends on its highest role. */
function permissionFor(roles: readonly Role[]) {
  if (roles.includes("SUPER_ADMIN")) return "super_admin.manage";
  if (roles.includes("ADMIN")) return "admin.manage";
  return "user.manage";
}

/**
 * Runs a change to another account. Changes run one at a time and check the actor
 * again inside the transaction. Because nobody can change their own account, an
 * active superadmin always remains, even if two act on each other at once.
 */
async function changeAccount(
  db: Database,
  request: FastifyRequest,
  targetId: string,
  permissionsNeeded: (target: Account) => string[],
  change: (tx: Transaction, target: Account) => Promise<void>,
): Promise<UserDetail> {
  const actorId = currentAccount(request).id;
  if (actorId === targetId) throw forbidden("You cannot change your own account here");

  return db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(${ACCOUNT_CHANGE_LOCK})`);
    const actor = await findAccount(tx, actorId);
    const target = await lockAccount(tx, targetId);
    if (!target) throw notFound("User not found");
    if (
      actor?.status !== "ACTIVE" ||
      !permissionsNeeded(target).every((key) => actor.permissions.includes(key))
    ) {
      throw forbidden();
    }
    await change(tx, target);
    return (await findUserDetail(tx, targetId))!;
  });
}

function assertStatus(target: Account, expected: AccountStatus) {
  if (target.status !== expected) {
    throw new AppError(409, "INVALID_STATUS", `This account is ${target.status.toLowerCase()}`);
  }
}

export const suspendUser = (
  db: Database,
  request: FastifyRequest,
  targetId: string,
  reason: string,
) =>
  changeAccount(
    db,
    request,
    targetId,
    (target) => [permissionFor(target.roles)],
    async (tx, target) => {
      assertStatus(target, "ACTIVE");
      await tx
        .update(users)
        .set({ status: "SUSPENDED", suspendedReason: reason })
        .where(eq(users.id, targetId));
      await recordAudit(tx, request, {
        action: "account.suspend",
        resourceType: "user",
        resourceId: targetId,
        metadata: { reason },
      });
      await accountSuspended(tx, targetId);
    },
  );

export const reactivateUser = (db: Database, request: FastifyRequest, targetId: string) =>
  changeAccount(
    db,
    request,
    targetId,
    (target) => [permissionFor(target.roles)],
    async (tx, target) => {
      assertStatus(target, "SUSPENDED");
      await tx
        .update(users)
        .set({ status: "ACTIVE", suspendedReason: null })
        .where(eq(users.id, targetId));
      await recordAudit(tx, request, {
        action: "account.reactivate",
        resourceType: "user",
        resourceId: targetId,
      });
      await accountReactivated(tx, targetId);
    },
  );

const roleAudit = (action: string, targetId: string, role: AdminRole) => ({
  action,
  resourceType: "user",
  resourceId: targetId,
  isSensitive: true,
  metadata: { role },
});

export const grantAdminRole = (
  db: Database,
  request: FastifyRequest,
  targetId: string,
  role: AdminRole,
) =>
  changeAccount(
    db,
    request,
    targetId,
    () => [permissionFor([role])],
    async (tx, target) => {
      assertStatus(target, "ACTIVE");
      const added = await tx
        .insert(userRoles)
        .values({ userId: targetId, role, grantedBy: currentAccount(request).id })
        .onConflictDoNothing()
        .returning({ role: userRoles.role });
      if (added.length > 0) {
        await recordAudit(tx, request, roleAudit("role.grant", targetId, role));
        await adminRoleChanged(tx, targetId, role, true);
      }
    },
  );

export const revokeAdminRole = (
  db: Database,
  request: FastifyRequest,
  targetId: string,
  role: AdminRole,
) =>
  changeAccount(
    db,
    request,
    targetId,
    () => [permissionFor([role])],
    async (tx) => {
      const removed = await tx
        .delete(userRoles)
        .where(and(eq(userRoles.userId, targetId), eq(userRoles.role, role)))
        .returning({ role: userRoles.role });
      if (removed.length > 0) {
        await recordAudit(tx, request, roleAudit("role.revoke", targetId, role));
        await adminRoleChanged(tx, targetId, role, false);
      }
    },
  );
