import type { Database } from "@mschools/database";
import type { FastifyRequest } from "fastify";
import { type Account, findAccount } from "../modules/auth/auth.repository.js";
import type { VerifyToken } from "../modules/auth/token-verifier.js";
import { AppError, unauthenticated } from "../utils/errors.js";

declare module "fastify" {
  interface FastifyRequest {
    account: Account | null;
  }
  interface FastifyInstance {
    authenticate: (request: FastifyRequest) => Promise<void>;
  }
}

/**
 * Identity comes only from the verified token. Status, roles and permissions are
 * read from the database on every request, so changes apply immediately.
 */
export function createAuthenticate(db: Database, verifyToken: VerifyToken) {
  return async (request: FastifyRequest) => {
    const token = /^Bearer ([^\s]+)$/i.exec(request.headers.authorization ?? "")?.[1];
    if (!token) throw unauthenticated();

    const account = await findAccount(db, await verifyToken(token));
    if (!account) {
      throw new AppError(403, "ACCOUNT_NOT_REGISTERED", "Complete your registration to continue");
    }
    if (account.status !== "ACTIVE") {
      throw new AppError(403, "ACCOUNT_INACTIVE", "This account is not active");
    }
    request.account = account;
  };
}

/** The signed-in account, for routes protected by authenticate. */
export function currentAccount(request: FastifyRequest): Account {
  if (!request.account) throw unauthenticated();
  return request.account;
}
