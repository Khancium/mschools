import {
  ACCOUNT_STATUSES,
  AVAILABILITY_EXCEPTION_TYPES,
  BOOKING_CANCELLATION_REASONS,
  BOOKING_PARTIES,
  BOOKING_STATUSES,
  COURSE_STATUSES,
  DOCUMENT_TYPES,
  QUALIFICATION_TYPES,
  ROLES,
  TUTOR_APPLICATION_STATUSES,
  TUTOR_PROFILE_STATUSES,
} from "@mschools/constants";
import { pgEnum } from "drizzle-orm/pg-core";

export const appRole = pgEnum("app_role", ROLES);
export const accountStatus = pgEnum("account_status", ACCOUNT_STATUSES);
export const applicationStatus = pgEnum("application_status", TUTOR_APPLICATION_STATUSES);
export const documentType = pgEnum("document_type", DOCUMENT_TYPES);
export const tutorProfileStatus = pgEnum("tutor_profile_status", TUTOR_PROFILE_STATUSES);
export const languageUse = pgEnum("language_use", ["TEACHES", "SPEAKS"]);
export const qualificationType = pgEnum("qualification_type", QUALIFICATION_TYPES);
export const availabilityExceptionType = pgEnum(
  "availability_exception_type",
  AVAILABILITY_EXCEPTION_TYPES,
);
export const calendarProvider = pgEnum("calendar_provider", ["GOOGLE"]);
export const calendarConnectionStatus = pgEnum("calendar_connection_status", [
  "ACTIVE",
  "ERROR",
  "REVOKED",
]);
export const bookingStatus = pgEnum("booking_status", BOOKING_STATUSES);
export const bookingCancellationReason = pgEnum(
  "booking_cancellation_reason",
  BOOKING_CANCELLATION_REASONS,
);
export const bookingParty = pgEnum("booking_party", BOOKING_PARTIES);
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
