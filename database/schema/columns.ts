import { customType, timestamp } from "drizzle-orm/pg-core";

export const instant = (name: string) => timestamp(name, { withTimezone: true });

export const createdAt = () => instant("created_at").notNull().defaultNow();

export const timestamps = () => ({
  createdAt: createdAt(),
  updatedAt: instant("updated_at")
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
});

export const bytea = customType<{ data: Buffer }>({ dataType: () => "bytea" });

/** Written with SQL such as tstzrange(a, b), and read as PostgreSQL range text. */
export const tstzrange = customType<{ data: string }>({ dataType: () => "tstzrange" });
