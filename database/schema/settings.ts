import { boolean, index, jsonb, pgTable, text, uuid } from "drizzle-orm/pg-core";
import { users } from "./accounts.ts";
import { timestamps } from "./columns.ts";

export const platformSettings = pgTable(
  "platform_settings",
  {
    key: text("key").primaryKey(),
    value: jsonb("value").notNull(),
    description: text("description").notNull(),
    adminEditable: boolean("admin_editable").notNull().default(false),
    updatedBy: uuid("updated_by").references(() => users.id, { onDelete: "restrict" }),
    ...timestamps(),
  },
  (t) => [index("platform_settings_updated_by_idx").on(t.updatedBy)],
).enableRLS();
