import { z } from "zod";

export const uuidSchema = z.uuid();

export const paginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});
export type PaginationQuery = z.infer<typeof paginationQuerySchema>;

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

/** ISO 4217 code format. Which currencies are supported is a backend decision. */
export const currencyCodeSchema = z.string().regex(/^[A-Z]{3}$/);

/** Money is always an integer number of minor units, never a float. */
export const minorUnitsSchema = z.number().int().min(0);
