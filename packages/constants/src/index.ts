export const API_PREFIX = "/api/v1";

export const SUPPORTED_CURRENCIES = ["USD"] as const;
export type Currency = (typeof SUPPORTED_CURRENCIES)[number];

export const ROLES = ["USER", "TUTOR", "ADMIN", "SUPER_ADMIN"] as const;
export type Role = (typeof ROLES)[number];

export const TUTOR_APPLICATION_STATUSES = [
  "DRAFT",
  "PENDING",
  "UNDER_REVIEW",
  "APPROVED",
  "REJECTED",
  "WITHDRAWN",
] as const;
export type TutorApplicationStatus = (typeof TUTOR_APPLICATION_STATUSES)[number];

/** CANCELLED_BY_ADMIN extends the list in spec section 12.2; see docs/DATABASE_SCHEMA.md. */
export const BOOKING_STATUSES = [
  "DRAFT",
  "PENDING_CONFIRMATION",
  "CONFIRMED",
  "CANCELLED_BY_STUDENT",
  "CANCELLED_BY_TUTOR",
  "CANCELLED_BY_ADMIN",
  "COMPLETED",
  "NO_SHOW",
  "EXPIRED",
] as const;
export type BookingStatus = (typeof BOOKING_STATUSES)[number];

export const COURSE_STATUSES = ["DRAFT", "PUBLISHED", "ARCHIVED"] as const;
export type CourseStatus = (typeof COURSE_STATUSES)[number];
