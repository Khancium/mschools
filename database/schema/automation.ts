import { sql } from "drizzle-orm";
import { index, jsonb, pgTable, smallint, text, uuid } from "drizzle-orm/pg-core";
import { instant, timestamps } from "./columns.ts";
import { deliveryStatus } from "./enums.ts";

/** Work queue for n8n, written in the same transaction as the change it reports. */
export const automationEvents = pgTable(
  "automation_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    type: text("type").notNull(),
    /** Record IDs and times only, never names or contact details. */
    data: jsonb("data").notNull(),
    status: deliveryStatus("status").notNull().default("PENDING"),
    attempts: smallint("attempts").notNull().default(0),
    nextAttemptAt: instant("next_attempt_at").notNull().defaultNow(),
    sentAt: instant("sent_at"),
    lastError: text("last_error"),
    ...timestamps(),
  },
  (t) => [
    index("automation_events_pending_idx")
      .on(t.nextAttemptAt)
      .where(sql`${t.status} = 'PENDING'`),
  ],
).enableRLS();
