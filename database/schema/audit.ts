import { bigint, boolean, index, inet, jsonb, pgTable, text, uuid } from "drizzle-orm/pg-core";
import { users } from "./accounts.ts";
import { createdAt } from "./columns.ts";
import { appRole } from "./enums.ts";

/** Append-only. Never store secrets, tokens or document contents in metadata. */
export const auditLogs = pgTable(
  "audit_logs",
  {
    id: bigint("id", { mode: "number" }).primaryKey().generatedAlwaysAsIdentity(),
    actorId: uuid("actor_id").references(() => users.id, { onDelete: "restrict" }),
    actorRoles: appRole("actor_roles").array().notNull(),
    action: text("action").notNull(),
    resourceType: text("resource_type").notNull(),
    resourceId: text("resource_id").notNull(),
    isSensitive: boolean("is_sensitive").notNull().default(false),
    metadata: jsonb("metadata").notNull().default({}),
    ipAddress: inet("ip_address"),
    requestId: text("request_id"),
    createdAt: createdAt(),
  },
  (t) => [
    index("audit_logs_resource_idx").on(t.resourceType, t.resourceId, t.createdAt),
    index("audit_logs_actor_id_idx").on(t.actorId, t.createdAt),
    index("audit_logs_created_at_idx").on(t.createdAt),
  ],
).enableRLS();
