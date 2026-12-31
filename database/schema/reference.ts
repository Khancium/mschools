import { boolean, pgTable, text, uuid } from "drizzle-orm/pg-core";
import { timestamps } from "./columns.ts";

export const languages = pgTable("languages", {
  code: text("code").primaryKey(),
  name: text("name").notNull().unique(),
  isActive: boolean("is_active").notNull().default(true),
  ...timestamps(),
}).enableRLS();

const lookupColumns = () => ({
  id: uuid("id").primaryKey().defaultRandom(),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  isActive: boolean("is_active").notNull().default(true),
  ...timestamps(),
});

export const specializations = pgTable("specializations", lookupColumns()).enableRLS();
export const serviceCategories = pgTable("service_categories", lookupColumns()).enableRLS();
export const courseCategories = pgTable("course_categories", lookupColumns()).enableRLS();
