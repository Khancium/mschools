import { ACCOUNT_STATUSES, COUNTRY_CODES, ROLES } from "@mschools/constants";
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

const fullNameSchema = z.string().trim().min(2, "Enter your full name").max(120);
const countryCodeSchema = z
  .string()
  .refine((code) => COUNTRY_CODES.includes(code), { error: "Choose a country" });
const languageCodeSchema = z.string().min(2, "Choose a language").max(35);

/** The email comes from the verified access token, never from the request. */
export const registerAccountSchema = z.strictObject({
  fullName: fullNameSchema,
  countryCode: countryCodeSchema,
  preferredLanguage: languageCodeSchema,
  timeZone: timeZoneSchema,
});
export type RegisterAccountInput = z.infer<typeof registerAccountSchema>;

export const profileSchema = z.strictObject({
  ...registerAccountSchema.shape,
  city: z.string().trim().min(1).max(120).nullable(),
  phone: z
    .string()
    .trim()
    .regex(/^\+?[0-9 ()-]{6,20}$/, "Enter a valid phone number")
    .nullable(),
});
export type ProfileInput = z.infer<typeof profileSchema>;

export const updateProfileSchema = profileSchema
  .partial()
  .refine((changes) => Object.keys(changes).length > 0, { error: "Provide at least one field" });
export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;

export const userListQuerySchema = paginationQuerySchema.extend({
  search: z.string().trim().min(1).max(200).optional(),
  role: z.enum(ROLES).optional(),
  status: z.enum(ACCOUNT_STATUSES).optional(),
});
export type UserListQuery = z.infer<typeof userListQuerySchema>;

export const suspendUserSchema = z.strictObject({
  reason: z.string().trim().min(3, "Give a reason").max(500),
});
export type SuspendUserInput = z.infer<typeof suspendUserSchema>;

export const passwordSchema = z.string().min(8, "Use at least 8 characters").max(72);
