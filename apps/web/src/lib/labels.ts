import { formatMoney } from "@mschools/validation";
import type {
  AccountStatus,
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
