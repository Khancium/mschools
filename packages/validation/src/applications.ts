import {
  DOCUMENT_TYPES,
  LANGUAGE_LEVELS,
  LESSON_DURATIONS,
  MIN_TUTOR_AGE,
  QUALIFICATION_TYPES,
  STUDENT_GROUPS,
  TEACHING_FORMATS,
  TUTOR_APPLICATION_STATUSES,
} from "@mschools/constants";
import { z } from "zod";
import { countryCodeSchema, fullNameSchema, paginationQuerySchema, phoneSchema } from "./common.js";

const shortText = z.string().trim().max(200);
const longText = z.string().trim().max(5000);
const languageCode = z.string().max(35);

// Drafts: the right shape and size, but anything may still be missing.

const teachingDraftSchema = z.strictObject({
  languagesTaught: z
    .array(
      z.strictObject({
        code: languageCode,
        dialects: z.array(z.string().trim().min(1).max(60)).max(10),
      }),
    )
    .max(20),
  languagesSpoken: z
    .array(z.strictObject({ code: languageCode, level: z.enum(LANGUAGE_LEVELS) }))
    .max(20),
  specializationIds: z.array(z.uuid()).max(20),
  studentGroups: z.array(z.enum(STUDENT_GROUPS)).max(STUDENT_GROUPS.length),
  experienceYears: z.number().int().min(0).max(80).nullable(),
  methodology: longText,
});
export type TeachingDraft = z.infer<typeof teachingDraftSchema>;

const dateOrNull = z.iso.date("Enter a valid date").nullable();

const educationDraftSchema = z.strictObject({
  type: z.enum(QUALIFICATION_TYPES),
  title: shortText,
  institution: shortText,
  startedOn: dateOrNull,
  completedOn: dateOrNull,
});
export type EducationDraft = z.infer<typeof educationDraftSchema>;

const preferencesDraftSchema = z.strictObject({
  teachingFormat: z.enum(TEACHING_FORMATS).nullable(),
  lessonDurations: z.array(z.literal(LESSON_DURATIONS)).max(LESSON_DURATIONS.length),
  availability: z.string().trim().max(1000),
});
export type PreferencesDraft = z.infer<typeof preferencesDraftSchema>;

export const applicationContentSchema = z.strictObject({
  fullName: z.string().trim().max(120).nullable(),
  dateOfBirth: dateOrNull,
  countryCode: countryCodeSchema.nullable(),
  city: z.string().trim().max(120).nullable(),
  phone: z.string().trim().max(20).nullable(),
  teaching: teachingDraftSchema,
  education: z.array(educationDraftSchema).max(20),
  preferences: preferencesDraftSchema,
  biography: longText.nullable(),
});
export type ApplicationContent = z.infer<typeof applicationContentSchema>;

export const saveApplicationSchema = applicationContentSchema.partial();
export type SaveApplicationInput = z.infer<typeof saveApplicationSchema>;

// Submissions: everything the reviewers need.

const required = (message: string) => z.string(message).trim().min(1, message);
const unique = (values: readonly unknown[]) => new Set(values).size === values.length;

/** The latest birth date of someone who is old enough today, in UTC. ISO dates sort as text. */
const latestBirthDate = () => {
  const today = new Date().toISOString().slice(0, 10);
  return `${Number(today.slice(0, 4)) - MIN_TUTOR_AGE}${today.slice(4)}`;
};

const birthDateSchema = z.iso
  .date("Enter your date of birth")
  .refine((date) => date >= "1900-01-01", { error: "Enter a valid date of birth" })
  .refine((date) => date <= latestBirthDate(), {
    error: `Tutors must be at least ${MIN_TUTOR_AGE} years old`,
  });

// Also used for the tutor profiles that approved applications become.

export const teachingSchema = teachingDraftSchema.extend({
  languagesTaught: z
    .array(
      z.strictObject({
        code: required("Choose a language").max(35),
        dialects: z.array(z.string().trim().min(1).max(60)).max(10),
      }),
    )
    .min(1, "Add a language that you teach")
    .max(20)
    .refine((items) => unique(items.map(({ code }) => code)), {
      error: "Add each language once",
    }),
  languagesSpoken: z
    .array(
      z.strictObject({
        code: required("Choose a language").max(35),
        level: z.enum(LANGUAGE_LEVELS),
      }),
    )
    .min(1, "Add a language that you speak")
    .max(20)
    .refine((items) => unique(items.map(({ code }) => code)), {
      error: "Add each language once",
    }),
  specializationIds: z
    .array(z.uuid())
    .min(1, "Choose at least one specialization")
    .max(20)
    .refine(unique, { error: "Choose each specialization once" }),
  studentGroups: z.array(z.enum(STUDENT_GROUPS)).min(1, "Choose at least one student group"),
  experienceYears: z.number("Enter your years of experience").int().min(0).max(80),
  methodology: longText.min(20, "Describe your teaching in at least 20 characters"),
});

export const qualificationSchema = educationDraftSchema.extend({
  title: required("Enter the title").max(200),
  institution: required("Enter the institution").max(200),
});
export const hasOrderedDates = ({
  startedOn,
  completedOn,
}: Pick<EducationDraft, "startedOn" | "completedOn">) =>
  !startedOn || !completedOn || completedOn >= startedOn;
export const ORDERED_DATES_ERROR = {
  error: "The end date is before the start date",
  path: ["completedOn"],
};

export const biographySchema = z
  .string("Write a short biography")
  .pipe(longText.min(50, "Write at least 50 characters about yourself"));

export const applicationSubmissionSchema = z.strictObject({
  fullName: z.string("Enter your full name").pipe(fullNameSchema),
  dateOfBirth: birthDateSchema,
  countryCode: z.string("Choose a country").pipe(countryCodeSchema),
  city: required("Enter your city").max(120),
  phone: z.string("Enter your phone number").pipe(phoneSchema),
  teaching: teachingSchema,
  education: z
    .array(qualificationSchema.refine(hasOrderedDates, ORDERED_DATES_ERROR))
    .min(1, "Add at least one qualification")
    .max(20),
  preferences: preferencesDraftSchema.extend({
    teachingFormat: z.enum(TEACHING_FORMATS, "Choose a teaching format"),
    lessonDurations: z.array(z.literal(LESSON_DURATIONS)).min(1, "Choose a lesson length"),
  }),
  biography: biographySchema,
});
export type ApplicationSubmission = z.infer<typeof applicationSubmissionSchema>;

export const documentUploadQuerySchema = z.strictObject({
  type: z.enum(DOCUMENT_TYPES),
  filename: z.string().trim().min(1).max(200),
});
export type DocumentUploadQuery = z.infer<typeof documentUploadQuerySchema>;

const reviewText = z.string().trim().min(3, "Write at least 3 characters").max(2000);
/** One text field: a note, a question, an answer or a reason. */
export const reviewTextSchema = z.strictObject({ text: reviewText });
export type ReviewTextInput = z.infer<typeof reviewTextSchema>;

export const applicationListQuerySchema = paginationQuerySchema.extend({
  search: z.string().trim().min(1).max(200).optional(),
  status: z.enum(TUTOR_APPLICATION_STATUSES).exclude(["DRAFT"]).optional(),
});
export type ApplicationListQuery = z.infer<typeof applicationListQuerySchema>;
