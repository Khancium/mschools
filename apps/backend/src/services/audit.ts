import { auditLogs, type Transaction } from "@mschools/database";
import type { FastifyRequest } from "fastify";
import { currentAccount } from "../middleware/authenticate.js";

interface AuditEntry {
  action: string;
  resourceType: string;
  resourceId: string;
  isSensitive?: boolean;
  /** Never include secrets, tokens or document contents. */
  metadata?: Record<string, unknown>;
}

/** Call inside the transaction that makes the change, so neither exists alone. */
export async function recordAudit(tx: Transaction, request: FastifyRequest, entry: AuditEntry) {
  const actor = currentAccount(request);
  await tx.insert(auditLogs).values({
    ...entry,
    actorId: actor.id,
    actorRoles: actor.roles,
    ipAddress: request.ip,
    requestId: request.id,
  });
}
