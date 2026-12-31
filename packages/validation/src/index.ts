import { ACCOUNT_STATUSES, ROLES } from "@mschools/constants";
import { z } from "zod";
import { countryCodeSchema, fullNameSchema, paginationQuerySchema, phoneSchema } from "./common.js";

export * from "./applications.js";
export * from "./money.js";
export * from "./tutors.js";
export { type PaginationQuery, paginationQuerySchema } from "./common.js";

export const uuidSchema = z.uuid();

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
  phone: phoneSchema.nullable(),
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

export const auditListQuerySchema = paginationQuerySchema.extend({
  action: z.string().trim().min(1).max(100).optional(),
});
export type AuditListQuery = z.infer<typeof auditListQuerySchema>;

/** Every platform setting and the values it accepts. */
export const PLATFORM_SETTINGS = {
  "pricing.markup_bps": z.number().int().min(0).max(10_000),
  "booking.cancellation_notice_minutes": z.number().int().min(0).max(43_200),
} as const;
export type PlatformSettingKey = keyof typeof PLATFORM_SETTINGS;
