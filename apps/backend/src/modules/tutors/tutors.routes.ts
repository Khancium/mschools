import { LANGUAGE_LEVELS, QUALIFICATION_TYPES, TUTOR_PROFILE_STATUSES } from "@mschools/constants";
import type { Database } from "@mschools/database";
import type { PublicTutor, TutorCard, TutorProfile } from "@mschools/types";
import {
  tutorListQuerySchema,
  tutorProfileSchema,
  tutorStatusSchema,
  uuidSchema,
} from "@mschools/validation";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import { requirePermission } from "../../middleware/authorize.js";
import type { FileStorage } from "../../services/file-storage.js";
import { notFound } from "../../utils/errors.js";
import { getTutorProfile, saveTutorProfile, setTutorStatus } from "./tutor-profile.service.js";
import { findPublicTutor, listTutors } from "./tutors.repository.js";

const cardFields = {
  slug: z.string(),
  fullName: z.string(),
  avatarUrl: z.string().nullable(),
  headline: z.string().nullable(),
  countryCode: z.string().nullable(),
  experienceYears: z.number().nullable(),
  languagesTaught: z.array(
    z.object({ code: z.string(), name: z.string(), dialects: z.array(z.string()) }),
  ),
  specializations: z.array(z.string()),
};
const tutorCardSchema = z.object({
  ...cardFields,
  fromPriceMinor: z.number().nullable(),
  offersTrial: z.boolean(),
  currency: z.string(),
}) satisfies z.ZodType<TutorCard>;

const qualification = {
  type: z.enum(QUALIFICATION_TYPES),
  title: z.string(),
  institution: z.string(),
  startedOn: z.string().nullable(),
  completedOn: z.string().nullable(),
};

const publicTutorSchema = z.object({
  ...cardFields,
  city: z.string().nullable(),
  biography: z.string().nullable(),
  methodology: z.string().nullable(),
  languagesSpoken: z.array(
    z.object({ code: z.string(), name: z.string(), level: z.enum(LANGUAGE_LEVELS).nullable() }),
  ),
  qualifications: z.array(z.object(qualification)),
  services: z.array(
    z.object({
      id: z.uuid(),
      category: z.string(),
      title: z.string(),
      description: z.string(),
      introduction: z.string().nullable(),
      currency: z.string(),
      durations: z.array(
        z.object({ id: z.uuid(), durationMinutes: z.number(), studentPriceMinor: z.number() }),
      ),
    }),
  ),
}) satisfies z.ZodType<PublicTutor>;

const profileSchema = z.object({
  id: z.uuid(),
  slug: z.string(),
  status: z.enum(TUTOR_PROFILE_STATUSES),
  fullName: z.string(),
  headline: z.string().nullable(),
  biography: z.string().nullable(),
  methodology: z.string().nullable(),
  experienceYears: z.number().nullable(),
  languagesTaught: z.array(z.object({ code: z.string(), dialects: z.array(z.string()) })),
  languagesSpoken: z.array(z.object({ code: z.string(), level: z.enum(LANGUAGE_LEVELS) })),
  specializationIds: z.array(z.uuid()),
  qualifications: z.array(z.object({ ...qualification, isPublic: z.boolean() })),
}) satisfies z.ZodType<TutorProfile>;

interface Options {
  db: Database;
  storage: FileStorage;
}

export const tutorRoutes: FastifyPluginAsyncZod<Options> = async (app, { db, storage }) => {
  /** Tutors stay visible, without pictures, when file storage is unavailable. */
  const linkPictures = async <T extends { avatarPath: string | null }>(items: T[]) => {
    const paths = items.flatMap(({ avatarPath }) => (avatarPath ? [avatarPath] : []));
    const links = await storage.signedUrls("avatars", paths, 3600).catch((error: unknown) => {
      app.log.error(error, "Profile pictures could not be linked");
      return new Map<string, string>();
    });
    return items.map(({ avatarPath, ...item }) => ({
      ...item,
      avatarUrl: (avatarPath && links.get(avatarPath)) || null,
    }));
  };

  app.get(
    "/tutors",
    {
      schema: {
        tags: ["tutors"],
        summary: "Tutors with at least one active service",
        querystring: tutorListQuerySchema,
        response: {
          200: z.object({
            data: z.array(tutorCardSchema),
            meta: z.object({ page: z.number(), pageSize: z.number(), total: z.number() }),
          }),
        },
      },
    },
    async ({ query }) => {
      const { tutors, total } = await listTutors(db, query);
      return {
        data: await linkPictures(tutors),
        meta: { page: query.page, pageSize: query.pageSize, total },
      };
    },
  );

  app.get(
    "/tutors/:slug",
    {
      schema: {
        tags: ["tutors"],
        summary: "A public tutor profile with its active services",
        params: z.object({ slug: z.string().max(200) }),
        response: { 200: z.object({ data: publicTutorSchema }) },
      },
    },
    async ({ params }) => {
      const tutor = await findPublicTutor(db, params.slug);
      if (!tutor) throw notFound("Tutor not found");
      const [data] = await linkPictures([tutor]);
      return { data: data! };
    },
  );

  const shared = {
    tags: ["tutors"],
    security: [{ bearerAuth: [] }],
    params: z.object({ id: uuidSchema }),
    response: { 200: z.object({ data: profileSchema }) },
  };
  const onRequest = [app.authenticate, requirePermission("tutor_profile.manage")];

  app.get(
    "/tutor-profiles/:id",
    { onRequest, schema: { ...shared, summary: "A tutor profile for editing" } },
    async (request) => ({ data: await getTutorProfile(db, request, request.params.id) }),
  );

  app.put(
    "/tutor-profiles/:id",
    {
      onRequest,
      schema: { ...shared, summary: "Replace a tutor profile", body: tutorProfileSchema },
    },
    async (request) => {
      await saveTutorProfile(db, request, request.params.id, request.body);
      return { data: await getTutorProfile(db, request, request.params.id) };
    },
  );

  app.put(
    "/tutor-profiles/:id/status",
    {
      onRequest,
      schema: { ...shared, summary: "Show, hide or suspend a profile", body: tutorStatusSchema },
    },
    async (request) => {
      await setTutorStatus(db, request, request.params.id, request.body.status);
      return { data: await getTutorProfile(db, request, request.params.id) };
    },
  );
};
