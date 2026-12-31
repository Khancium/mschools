import {
  BOOKING_STATUSES,
  COURSE_STATUSES,
  ROLES,
  TUTOR_APPLICATION_STATUSES,
} from "@mschools/constants";
import { pgEnum } from "drizzle-orm/pg-core";

export const appRole = pgEnum("app_role", ROLES);
export const accountStatus = pgEnum("account_status", ["ACTIVE", "SUSPENDED", "DEACTIVATED"]);
export const applicationStatus = pgEnum("application_status", TUTOR_APPLICATION_STATUSES);
export const documentType = pgEnum("document_type", ["CV", "QUALIFICATION", "SUPPORTING", "OTHER"]);
export const tutorProfileStatus = pgEnum("tutor_profile_status", ["ACTIVE", "HIDDEN", "SUSPENDED"]);
export const languageUse = pgEnum("language_use", ["TEACHES", "SPEAKS"]);
export const qualificationType = pgEnum("qualification_type", [
  "EDUCATION",
  "DEGREE",
  "CERTIFICATION",
  "PROFESSIONAL",
]);
export const availabilityExceptionType = pgEnum("availability_exception_type", [
  "AVAILABLE",
  "UNAVAILABLE",
]);
export const calendarProvider = pgEnum("calendar_provider", ["GOOGLE"]);
export const calendarConnectionStatus = pgEnum("calendar_connection_status", [
  "ACTIVE",
  "ERROR",
  "REVOKED",
]);
export const bookingStatus = pgEnum("booking_status", BOOKING_STATUSES);
export const bookingCancellationReason = pgEnum("booking_cancellation_reason", [
  "SCHEDULE_CONFLICT",
  "ILLNESS",
  "DISPUTE",
  "POLICY",
  "OTHER",
]);
export const bookingParty = pgEnum("booking_party", ["STUDENT", "TUTOR"]);
export const courseLevel = pgEnum("course_level", [
  "BEGINNER",
  "INTERMEDIATE",
  "ADVANCED",
  "ALL_LEVELS",
]);
export const courseStatus = pgEnum("course_status", COURSE_STATUSES);
export const enrollmentStatus = pgEnum("enrollment_status", [
  "ACTIVE",
  "COMPLETED",
  "WITHDRAWN",
  "REVOKED",
]);
export const resourceType = pgEnum("resource_type", [
  "IMAGE",
  "VIDEO_LINK",
  "DOCUMENT",
  "WORKSHEET",
  "AUDIO",
  "LINK",
]);
export const notificationChannel = pgEnum("notification_channel", ["EMAIL"]);
export const deliveryStatus = pgEnum("delivery_status", ["PENDING", "SENT", "FAILED", "SKIPPED"]);
