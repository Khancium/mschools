import type { Role } from "@mschools/constants";
import type { FastifyRequest } from "fastify";
import type { Account } from "../modules/auth/auth.repository.js";
import { forbidden, notFound } from "../utils/errors.js";
import { currentAccount } from "./authenticate.js";

/** Use after authenticate: onRequest: [app.authenticate, requirePermission("...")] */
export const requirePermission = (permission: string) => async (request: FastifyRequest) => {
  if (!currentAccount(request).permissions.includes(permission)) throw forbidden();
};

export const requireRole =
  (...allowed: Role[]) =>
  async (request: FastifyRequest) => {
    if (!currentAccount(request).roles.some((role) => allowed.includes(role))) throw forbidden();
  };

export const isAdmin = (account: Account) =>
  account.roles.includes("ADMIN") || account.roles.includes("SUPER_ADMIN");

/** For "Own" permissions. Reports 404, so other people's records stay undisclosed. */
export function assertOwner(account: Account, ownerId: string) {
  if (account.id !== ownerId) throw notFound();
}

/** For records that admins may also manage. */
export function assertOwnerOrAdmin(account: Account, ownerId: string) {
  if (!isAdmin(account)) assertOwner(account, ownerId);
}
