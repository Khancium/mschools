import type { Database } from "@mschools/database";
import type { FastifyRequest } from "fastify";
import { type Account, findAccount } from "../modules/auth/auth.repository.js";
import type { Identity, VerifyToken } from "../modules/auth/token-verifier.js";
import { AppError, unauthenticated } from "../utils/errors.js";

declare module "fastify" {
  interface FastifyRequest {
    identity: Identity | null;
    account: Account | null;
  }
  interface FastifyInstance {
    /** Accepts any valid token, including one without an mschools account. */
    identify: (request: FastifyRequest) => Promise<void>;
    /** Requires an active mschools account. */
    authenticate: (request: FastifyRequest) => Promise<void>;
  }
}

export function createIdentify(verifyToken: VerifyToken) {
  return async (request: FastifyRequest) => {
    const token = /^Bearer ([^\s]+)$/i.exec(request.headers.authorization ?? "")?.[1];
    if (!token) throw unauthenticated();
    request.identity = await verifyToken(token);
  };
}

/**
 * Identity comes only from the verified token. Status, roles and permissions are
 * read from the database on every request, so changes apply immediately.
 */
export function createAuthenticate(db: Database, verifyToken: VerifyToken) {
  const identify = createIdentify(verifyToken);

  return async (request: FastifyRequest) => {
    await identify(request);
    const account = await findAccount(db, currentIdentity(request).userId);
    if (!account) {
      throw new AppError(403, "ACCOUNT_NOT_REGISTERED", "Complete your registration to continue");
    }
    if (account.status !== "ACTIVE") {
      throw new AppError(403, "ACCOUNT_INACTIVE", "This account is not active");
    }
    request.account = account;
  };
}

export function currentIdentity(request: FastifyRequest): Identity {
  if (!request.identity) throw unauthenticated();
  return request.identity;
}

/** The signed-in account, for routes protected by authenticate. */
export function currentAccount(request: FastifyRequest): Account {
  if (!request.account) throw unauthenticated();
  return request.account;
}
