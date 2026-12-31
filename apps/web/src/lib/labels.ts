import { formatMoney } from "@mschools/validation";
import type {
  AccountStatus,
  BookingCancellationReason,
  BookingParty,
  BookingStatus,
  CourseLevel,
  CourseStatus,
  EnrollmentStatus,
  ResourceType,
  DocumentType,
  LanguageLevel,
  QualificationType,
  Role,
  StudentGroup,
  TeachingFormat,
  TutorApplicationStatus,
  TutorProfileStatus,
} from "@mschools/constants";

export const roleLabel: Record<Role, string> = {
  USER: "User",
  TUTOR: "Tutor",
  ADMIN: "Admin",
  SUPER_ADMIN: "Superadmin",
};

export const statusLabel: Record<AccountStatus, string> = {
  ACTIVE: "Active",
  SUSPENDED: "Suspended",
  DEACTIVATED: "Deleted",
};

export const applicationStatusLabel: Record<TutorApplicationStatus, string> = {
  DRAFT: "Draft",
  PENDING: "Waiting for review",
  UNDER_REVIEW: "Under review",
  APPROVED: "Approved",
  REJECTED: "Rejected",
  WITHDRAWN: "Withdrawn",
};

export const documentTypeLabel: Record<DocumentType, string> = {
  CV: "CV",
  QUALIFICATION: "Qualification certificate",
  SUPPORTING: "Supporting document",
  OTHER: "Other",
};

export const qualificationTypeLabel: Record<QualificationType, string> = {
  EDUCATION: "Education",
  DEGREE: "Degree",
  CERTIFICATION: "Certification",
  PROFESSIONAL: "Professional qualification",
};

export const languageLevelLabel: Record<LanguageLevel, string> = {
  BASIC: "Basic",
  CONVERSATIONAL: "Conversational",
  FLUENT: "Fluent",
  NATIVE: "Native",
};

export const studentGroupLabel: Record<StudentGroup, string> = {
  CHILDREN: "Children",
  TEENAGERS: "Teenagers",
  ADULTS: "Adults",
  PROFESSIONALS: "Professionals",
};

export const teachingFormatLabel: Record<TeachingFormat, string> = {
  INDIVIDUAL: "Individual lessons",
  GROUP: "Group lessons",
  BOTH: "Both",
};

export const tutorStatusLabel: Record<TutorProfileStatus, string> = {
  ACTIVE: "Visible",
  HIDDEN: "Hidden",
  SUSPENDED: "Suspended",
};

/** Only trial lessons are free. */
export const priceLabel = (minor: number, currency: string) =>
  minor === 0 ? "Free trial" : formatMoney(minor, currency);

export const bookingStatusLabel: Record<BookingStatus, string> = {
  DRAFT: "Draft",
  PENDING_CONFIRMATION: "Waiting for confirmation",
  CONFIRMED: "Confirmed",
  CANCELLED_BY_STUDENT: "Cancelled by the student",
  CANCELLED_BY_TUTOR: "Cancelled by the tutor",
  CANCELLED_BY_ADMIN: "Cancelled by an administrator",
  COMPLETED: "Completed",
  NO_SHOW: "Missed",
  EXPIRED: "Expired",
};

export const cancellationReasonLabel: Record<BookingCancellationReason, string> = {
  SCHEDULE_CONFLICT: "Schedule conflict",
  ILLNESS: "Illness",
  DISPUTE: "Dispute",
  POLICY: "Platform rules",
  OTHER: "Other",
};

export const bookingPartyLabel: Record<BookingParty, string> = {
  STUDENT: "Student",
  TUTOR: "Tutor",
};

export const courseLevelLabel: Record<CourseLevel, string> = {
  BEGINNER: "Beginner",
  INTERMEDIATE: "Intermediate",
  ADVANCED: "Advanced",
  ALL_LEVELS: "All levels",
};

export const courseStatusLabel: Record<CourseStatus, string> = {
  DRAFT: "Draft",
  PUBLISHED: "Published",
  ARCHIVED: "Archived",
};

export const enrollmentStatusLabel: Record<EnrollmentStatus, string> = {
  ACTIVE: "Learning",
  COMPLETED: "Completed",
  WITHDRAWN: "Left",
  REVOKED: "Access removed",
};

export const resourceTypeLabel: Record<ResourceType, string> = {
  IMAGE: "Image",
  VIDEO_LINK: "Video link",
  DOCUMENT: "Document",
  WORKSHEET: "Worksheet",
  AUDIO: "Audio",
  LINK: "Link",
};
