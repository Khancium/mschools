import type {
  AccountStatus,
  DocumentType,
  LanguageLevel,
  QualificationType,
  Role,
  TutorApplicationStatus,
  TutorProfileStatus,
} from "@mschools/constants";
import type { ApplicationContent, TutorProfileInput } from "@mschools/validation";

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
  /** Temporary link to the profile picture. */
  avatarUrl: string | null;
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

export interface Specialization {
  id: string;
  name: string;
}

export interface ApplicationDocument {
  id: string;
  type: DocumentType;
  filename: string;
  sizeBytes: number;
  uploadedAt: string;
}

/** A question from a reviewer. It is open until respondedAt is set. */
export interface ApplicationInfoRequest {
  id: string;
  message: string;
  requestedAt: string;
  response: string | null;
  respondedAt: string | null;
}

export interface TutorApplication extends ApplicationContent {
  id: string;
  applicationNumber: number;
  status: TutorApplicationStatus;
  submittedAt: string | null;
  decidedAt: string | null;
  decisionReason: string | null;
  documents: ApplicationDocument[];
  infoRequests: ApplicationInfoRequest[];
}

export interface ApplicationSummary {
  id: string;
  applicationNumber: number;
  status: TutorApplicationStatus;
  fullName: string | null;
  email: string | null;
  countryCode: string | null;
  submittedAt: string;
  awaitingApplicant: boolean;
}

export interface ApplicationNote {
  id: string;
  authorName: string;
  body: string;
  createdAt: string;
}

export interface ApplicationEvent {
  id: string;
  fromStatus: TutorApplicationStatus | null;
  toStatus: TutorApplicationStatus;
  actorName: string | null;
  createdAt: string;
}

/** What reviewers see. Notes are never sent to the applicant. */
export interface ApplicationReview extends TutorApplication {
  userId: string;
  email: string | null;
  avatarUrl: string | null;
  notes: ApplicationNote[];
  events: ApplicationEvent[];
}

export interface FileLink {
  url: string;
  expiresInSeconds: number;
}

export interface AdminOverview {
  pendingApplications: number;
  applicationsUnderReview: number;
  activeUsers: number;
  tutors: number;
  suspendedUsers: number;
}

export interface AuditEntry {
  id: number;
  action: string;
  actorName: string | null;
  actorRoles: Role[];
  resourceType: string;
  resourceId: string;
  isSensitive: boolean;
  metadata: Record<string, unknown>;
  createdAt: string;
}

export interface PlatformSetting {
  key: string;
  description: string;
  value: number;
  /** Whether the signed-in administrator may change it. */
  editable: boolean;
}

export interface ServiceCategory {
  id: string;
  name: string;
}

/** What the tutor edits. Older profiles can miss texts that are now required. */
export interface TutorProfile extends Omit<
  TutorProfileInput,
  "biography" | "methodology" | "experienceYears"
> {
  id: string;
  slug: string;
  status: TutorProfileStatus;
  fullName: string;
  biography: string | null;
  methodology: string | null;
  experienceYears: number | null;
}

export interface PriceQuote {
  basePriceMinor: number;
  markupMinor: number;
  studentPriceMinor: number;
  currency: string;
}

/** A service as its tutor and administrators see it. */
export interface TutorService {
  id: string;
  categoryId: string;
  title: string;
  description: string;
  introduction: string | null;
  currency: string;
  isActive: boolean;
  durations: {
    id: string;
    durationMinutes: number;
    basePriceMinor: number;
    studentPriceMinor: number;
  }[];
}

/** A service as students see it. The tutor's own price is not included. */
export interface PublicService {
  id: string;
  category: string;
  title: string;
  description: string;
  introduction: string | null;
  currency: string;
  durations: { id: string; durationMinutes: number; studentPriceMinor: number }[];
}

export interface TaughtLanguage {
  code: string;
  name: string;
  dialects: string[];
}

export interface TutorCard {
  slug: string;
  fullName: string;
  avatarUrl: string | null;
  headline: string | null;
  countryCode: string | null;
  experienceYears: number | null;
  languagesTaught: TaughtLanguage[];
  specializations: string[];
  /** The lowest student price of a paid lesson, or null if only trials are offered. */
  fromPriceMinor: number | null;
  offersTrial: boolean;
  currency: string;
}

export interface PublicTutor extends Omit<
  TutorCard,
  "fromPriceMinor" | "offersTrial" | "currency"
> {
  city: string | null;
  biography: string | null;
  methodology: string | null;
  languagesSpoken: { code: string; name: string; level: LanguageLevel | null }[];
  qualifications: {
    type: QualificationType;
    title: string;
    institution: string;
    startedOn: string | null;
    completedOn: string | null;
  }[];
  services: PublicService[];
}
