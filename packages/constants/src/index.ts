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

/** Roles that a superadmin grants by hand. TUTOR comes only from an approved application. */
export const ADMIN_ROLES = ["ADMIN", "SUPER_ADMIN"] as const;
export type AdminRole = (typeof ADMIN_ROLES)[number];

export const ACCOUNT_STATUSES = ["ACTIVE", "SUSPENDED", "DEACTIVATED"] as const;
export type AccountStatus = (typeof ACCOUNT_STATUSES)[number];

/** ISO 3166-1 alpha-2. */
export const COUNTRY_CODES =
  "AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW".split(
    " ",
  );

export const QUALIFICATION_TYPES = [
  "EDUCATION",
  "DEGREE",
  "CERTIFICATION",
  "PROFESSIONAL",
] as const;
export type QualificationType = (typeof QUALIFICATION_TYPES)[number];

export const DOCUMENT_TYPES = ["CV", "QUALIFICATION", "SUPPORTING", "OTHER"] as const;
export type DocumentType = (typeof DOCUMENT_TYPES)[number];

export const DOCUMENT_MIME_TYPES = ["application/pdf", "image/jpeg", "image/png"] as const;
export const MAX_DOCUMENT_BYTES = 10 * 1024 * 1024;
export const MAX_APPLICATION_DOCUMENTS = 10;

export const AVATAR_MIME_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
export const MAX_AVATAR_BYTES = 2 * 1024 * 1024;

export const LANGUAGE_LEVELS = ["BASIC", "CONVERSATIONAL", "FLUENT", "NATIVE"] as const;
export type LanguageLevel = (typeof LANGUAGE_LEVELS)[number];

export const STUDENT_GROUPS = ["CHILDREN", "TEENAGERS", "ADULTS", "PROFESSIONALS"] as const;
export type StudentGroup = (typeof STUDENT_GROUPS)[number];

export const TEACHING_FORMATS = ["INDIVIDUAL", "GROUP", "BOTH"] as const;
export type TeachingFormat = (typeof TEACHING_FORMATS)[number];

/** Lesson lengths in minutes that tutors can offer. */
export const LESSON_DURATIONS = [15, 30, 45, 60, 90, 120] as const;

/** Checked when an application is submitted, and again when it is approved. */
export const MIN_TUTOR_AGE = 18;

/** HIDDEN is the tutor's choice. SUSPENDED is set and lifted only by administrators. */
export const TUTOR_PROFILE_STATUSES = ["ACTIVE", "HIDDEN", "SUSPENDED"] as const;
export type TutorProfileStatus = (typeof TUTOR_PROFILE_STATUSES)[number];

/** Only a trial lesson can be free, and it can be no longer than this. */
export const MAX_TRIAL_MINUTES = 30;
export const MAX_BASE_PRICE_MINOR = 1_000_000;
export const MAX_SERVICES_PER_TUTOR = 30;

export const BOOKING_CANCELLATION_REASONS = [
  "SCHEDULE_CONFLICT",
  "ILLNESS",
  "DISPUTE",
  "POLICY",
  "OTHER",
] as const;
export type BookingCancellationReason = (typeof BOOKING_CANCELLATION_REASONS)[number];

/** Reasons that only administrators can give. */
export const ADMIN_CANCELLATION_REASONS: readonly BookingCancellationReason[] = [
  "DISPUTE",
  "POLICY",
];

export const BOOKING_PARTIES = ["STUDENT", "TUTOR"] as const;
export type BookingParty = (typeof BOOKING_PARTIES)[number];

export const AVAILABILITY_EXCEPTION_TYPES = ["AVAILABLE", "UNAVAILABLE"] as const;
export type AvailabilityExceptionType = (typeof AVAILABILITY_EXCEPTION_TYPES)[number];

/** Lessons start on full and half hours of the tutor's clock. */
export const SLOT_STEP_MINUTES = 30;
export const MAX_AVAILABILITY_EXCEPTIONS = 100;

export const COURSE_LEVELS = ["BEGINNER", "INTERMEDIATE", "ADVANCED", "ALL_LEVELS"] as const;
export type CourseLevel = (typeof COURSE_LEVELS)[number];

/** WITHDRAWN is the student's choice. REVOKED is set by the tutor or an administrator. */
export const ENROLLMENT_STATUSES = ["ACTIVE", "COMPLETED", "WITHDRAWN", "REVOKED"] as const;
export type EnrollmentStatus = (typeof ENROLLMENT_STATUSES)[number];

export const RESOURCE_TYPES = [
  "IMAGE",
  "VIDEO_LINK",
  "DOCUMENT",
  "WORKSHEET",
  "AUDIO",
  "LINK",
] as const;
export type ResourceType = (typeof RESOURCE_TYPES)[number];

export const LINK_RESOURCE_TYPES = ["VIDEO_LINK", "LINK"] as const;
export const FILE_RESOURCE_TYPES = ["IMAGE", "DOCUMENT", "WORKSHEET", "AUDIO"] as const;
export type FileResourceType = (typeof FILE_RESOURCE_TYPES)[number];

export const COURSE_FILE_MIME_TYPES: Record<FileResourceType, readonly string[]> = {
  IMAGE: AVATAR_MIME_TYPES,
  DOCUMENT: ["application/pdf"],
  WORKSHEET: ["application/pdf"],
  AUDIO: ["audio/mpeg", "audio/wav"],
};
export const MAX_COURSE_FILE_BYTES = 20 * 1024 * 1024;

export const MAX_COURSES_PER_TUTOR = 50;
export const MAX_MODULES_PER_COURSE = 50;
export const MAX_LESSONS_PER_MODULE = 100;
export const MAX_RESOURCES_PER_LESSON = 20;

/** Pages of the web app that notifications point to. Mobile apps map the types themselves. */
export const NOTIFICATION_RESOURCE_PATHS = {
  application: () => "/apply",
  application_review: (id: string) => `/admin/applications/${id}`,
  booking: (id: string) => `/bookings/${id}`,
  course: (id: string) => `/teaching/courses/${id}`,
  enrollment: (id: string) => `/learning/${id}`,
  tutor_profile: () => "/teaching/profile",
} as const;
export type NotificationResourceType = keyof typeof NOTIFICATION_RESOURCE_PATHS;

/** Emails that users can switch off. Account and application emails are always sent. */
export const OPTIONAL_EMAILS = ["bookings", "courses", "announcements"] as const;
export type OptionalEmail = (typeof OPTIONAL_EMAILS)[number];

export const ANNOUNCEMENT_AUDIENCES = ["EVERYONE", "TUTORS"] as const;
export type AnnouncementAudience = (typeof ANNOUNCEMENT_AUDIENCES)[number];

/** Shown on the help page, and the only knowledge of the support assistant. */
export const HELP_TOPICS = [
  {
    title: "Finding a tutor",
    text: "Open Find a tutor and filter by language, specialization or type of lesson. The prices you see are what you pay. Some tutors offer one free trial of up to 30 minutes to each student.",
  },
  {
    title: "Booking a lesson",
    text: "Open a tutor's profile, choose a lesson and pick a free time. Times are shown in the time zone of your profile. The booking is confirmed at once, without waiting for the tutor. You cannot book two lessons at the same time.",
  },
  {
    title: "Cancelling a lesson",
    text: "Open the lesson under Lessons and choose to cancel. Students and tutors can normally cancel until 24 hours before the start. The lesson page shows the exact deadline. To change the time, cancel and book again.",
  },
  {
    title: "Paying",
    text: "Online payment is not available yet. There are no charges for cancelling.",
  },
  {
    title: "Joining a lesson",
    text: "mschools has no video calls yet, so lesson pages do not show a meeting link.",
  },
  {
    title: "Courses",
    text: "Open Courses, choose one and enrol. Courses are free at the moment. Follow the lessons under My learning at your own pace and mark them as completed. If you leave a course, your progress is kept.",
  },
  {
    title: "Becoming a tutor",
    text: "Open Become a tutor, fill in the application, upload your CV and submit it. You must be at least 18. An administrator reviews every application, may ask you a question, and decides. You see the result and the reason on the same page. After a rejection you can apply again.",
  },
  {
    title: "Teaching",
    text: "After approval, complete your Tutor profile, add Services with your prices, and set your Availability. Students find you once your profile is visible and a service is active. You can also publish courses under My courses.",
  },
  {
    title: "Your account",
    text: "Change your details, picture, password, time zone and emails under Profile. You can also delete your account there, after cancelling your upcoming lessons. Deleting cannot be undone.",
  },
] as const;
