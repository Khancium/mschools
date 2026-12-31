import { ANNOUNCEMENT_AUDIENCES } from "@mschools/constants";
import { z } from "zod";
import { paginationQuerySchema } from "./common.js";

export const notificationListQuerySchema = paginationQuerySchema.extend({
  filter: z.enum(["all", "unread"]).default("all"),
});
export type NotificationListQuery = z.infer<typeof notificationListQuerySchema>;

/** Which optional emails a user receives. Notifications in the app are always shown. */
export const emailPreferencesSchema = z.strictObject({
  bookings: z.boolean(),
  courses: z.boolean(),
  announcements: z.boolean(),
});
export type EmailPreferences = z.infer<typeof emailPreferencesSchema>;

export const announcementSchema = z.strictObject({
  title: z.string().trim().min(3, "Enter a title").max(150),
  body: z.string().trim().min(3, "Enter a message").max(2000),
  audience: z.enum(ANNOUNCEMENT_AUDIENCES),
  sendEmail: z.boolean(),
});
export type AnnouncementInput = z.infer<typeof announcementSchema>;
