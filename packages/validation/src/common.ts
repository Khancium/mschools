import { COUNTRY_CODES } from "@mschools/constants";
import { z } from "zod";

export const paginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});
export type PaginationQuery = z.infer<typeof paginationQuerySchema>;

export const fullNameSchema = z.string().trim().min(2, "Enter your full name").max(120);
export const countryCodeSchema = z
  .string()
  .refine((code) => COUNTRY_CODES.includes(code), { error: "Choose a country" });

export const phoneSchema = z
  .string()
  .trim()
  .regex(/^\+?[0-9 ()-]{6,20}$/, "Enter a valid phone number");

function isIanaTimeZone(value: string): boolean {
  // Intl also accepts fixed offsets such as "+05:00", which carry no DST rules.
  if (/^[+-]/.test(value)) return false;
  try {
    new Intl.DateTimeFormat("en", { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

export const timeZoneSchema = z
  .string()
  .min(1)
  .refine(isIanaTimeZone, { error: "Must be an IANA time zone, for example Asia/Karachi" });
