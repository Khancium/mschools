import type { AccountStatus, Role } from "@mschools/constants";

export type {
  AccountStatus,
  AdminRole,
  BookingStatus,
  CourseStatus,
  Role,
  TutorApplicationStatus,
} from "@mschools/constants";

export interface ApiSuccess<T> {
  data: T;
}

export interface PageMeta {
  page: number;
  pageSize: number;
  total: number;
}

export interface ApiPage<T> {
  data: T[];
  meta: PageMeta;
}

export interface ApiErrorBody {
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
}

export interface HealthStatus {
  status: "ok";
}

export interface CurrentAccount {
  id: string;
  email: string | null;
  roles: Role[];
  permissions: string[];
}

export interface Profile {
  fullName: string;
  countryCode: string | null;
  city: string | null;
  phone: string | null;
  preferredLanguage: string;
  timeZone: string;
}

/** Counts for the signed-in user's dashboard. */
export interface UserOverview {
  upcomingBookings: number;
  activeEnrollments: number;
  unreadNotifications: number;
}

export interface Language {
  code: string;
  name: string;
}

export interface UserSummary {
  id: string;
  email: string | null;
  fullName: string;
  status: AccountStatus;
  roles: Role[];
  createdAt: string;
}

export interface UserDetail extends UserSummary {
  countryCode: string | null;
  timeZone: string;
  suspendedReason: string | null;
}
