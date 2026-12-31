import type { Database } from "@mschools/database";
import type { CvSummary, ProfileSuggestion, TutorRecommendation } from "@mschools/types";
import {
  assistantInputSchema,
  cvSummaryInputSchema,
  profileSuggestionInputSchema,
  recommendationInputSchema,
} from "@mschools/validation";
import type { FastifyRequest } from "fastify";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import { currentAccount } from "../../middleware/authenticate.js";
import { requirePermission } from "../../middleware/authorize.js";
import { type AiClient, aiUnavailable } from "../../services/ai.js";
import type { FileStorage } from "../../services/file-storage.js";
import { linkPictures } from "../../services/picture-links.js";
import { tutorCardSchema } from "../tutors/tutors.routes.js";
import {
  answerQuestion,
  assistantSchema,
  cvSummarySchema,
  profileSuggestionSchema,
  recommendTutors,
  suggestProfile,
  summarizeCv,
} from "./ai.service.js";
import { createUsageLimit } from "./usage-limit.js";

interface Options {
  db: Database;
  storage: FileStorage;
  /** Null while no AI service is configured. */
  ai: AiClient | null;
}

const REQUESTS_PER_HOUR = 30;

const summaryResponse = cvSummarySchema.extend({
  filename: z.string(),
}) satisfies z.ZodType<CvSummary>;
const suggestionResponse = profileSuggestionSchema satisfies z.ZodType<ProfileSuggestion>;
const recommendationResponse = tutorCardSchema.extend({
  reason: z.string(),
}) satisfies z.ZodType<TutorRecommendation>;

export const aiRoutes: FastifyPluginAsyncZod<Options> = async (app, { db, storage, ai }) => {
  const shared = { tags: ["ai"], security: [{ bearerAuth: [] }] };
  const countUse = createUsageLimit(REQUESTS_PER_HOUR);

  /** The service, after checking that it is configured and that the caller may use it now. */
  const use = (request: FastifyRequest) => {
    if (!ai) throw aiUnavailable();
    countUse(currentAccount(request).id);
    return ai;
  };

  app.get(
    "/ai",
    {
      onRequest: app.authenticate,
      schema: {
        ...shared,
        summary: "Whether AI assistance is available",
        response: { 200: z.object({ data: z.object({ isEnabled: z.boolean() }) }) },
      },
    },
    async () => ({ data: { isEnabled: ai !== null } }),
  );

  app.post(
    "/ai/cv-summaries",
    {
      onRequest: [app.authenticate, requirePermission("application.review")],
      schema: {
        ...shared,
        summary: "Summarize the CV of a submitted application, without a recommendation",
        body: cvSummaryInputSchema,
        response: { 200: z.object({ data: summaryResponse }) },
      },
    },
    async (request) => ({
      data: await summarizeCv(db, storage, use(request), request, request.body.applicationId),
    }),
  );

  app.post(
    "/ai/profile-suggestions",
    {
      onRequest: [app.authenticate, requirePermission("tutor_profile.manage")],
      schema: {
        ...shared,
        summary: "Suggest better texts for a tutor profile. Nothing is saved",
        body: profileSuggestionInputSchema,
        response: { 200: z.object({ data: suggestionResponse }) },
      },
    },
    async (request) => ({ data: await suggestProfile(use(request), request.body) }),
  );

  app.post(
    "/ai/tutor-recommendations",
    {
      onRequest: app.authenticate,
      schema: {
        ...shared,
        summary: "Up to three listed tutors who fit what the student describes",
        body: recommendationInputSchema,
        response: { 200: z.object({ data: z.array(recommendationResponse) }) },
      },
    },
    async (request) => {
      const found = await recommendTutors(db, use(request), request.body.goal);
      const paths = found.map(({ avatarPath }) => avatarPath);
      const link = await linkPictures(storage, app.log, "avatars", paths);
      return {
        data: found.map(({ avatarPath, ...tutor }) => ({ ...tutor, avatarUrl: link(avatarPath) })),
      };
    },
  );

  app.post(
    "/ai/assistant",
    {
      onRequest: app.authenticate,
      schema: {
        ...shared,
        summary: "Answer a question about using the platform",
        body: assistantInputSchema,
        response: { 200: z.object({ data: assistantSchema }) },
      },
    },
    async (request) => ({ data: await answerQuestion(use(request), request.body) }),
  );
};
