import type { Database } from "@mschools/database";
import { applicationListQuerySchema, reviewTextSchema, uuidSchema } from "@mschools/validation";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import { requirePermission } from "../../middleware/authorize.js";
import type { FileStorage } from "../../services/file-storage.js";
import { notFound } from "../../utils/errors.js";
import { findApplicationReview, listApplications } from "./applications.repository.js";
import { applicationReviewSchema, applicationSummarySchema } from "./applications.schemas.js";
import {
  addNote,
  approveApplication,
  rejectApplication,
  requestInfo,
  startReview,
} from "./review.service.js";

interface Options {
  db: Database;
  storage: FileStorage;
}

const params = z.object({ id: uuidSchema });
const response = { 200: z.object({ data: applicationReviewSchema }) };
const shared = { tags: ["admin"], security: [{ bearerAuth: [] }] };

export const adminApplicationRoutes: FastifyPluginAsyncZod<Options> = async (
  app,
  { db, storage },
) => {
  const reviewer = [app.authenticate, requirePermission("application.review")];
  const decider = [app.authenticate, requirePermission("application.decide")];

  const load = async (id: string) => {
    const application = await findApplicationReview(db, storage, id);
    if (!application) throw notFound("Application not found");
    return { data: application };
  };

  app.get(
    "/admin/applications",
    {
      onRequest: reviewer,
      schema: {
        ...shared,
        summary: "Submitted tutor applications, oldest first",
        querystring: applicationListQuerySchema,
        response: {
          200: z.object({
            data: z.array(applicationSummarySchema),
            meta: z.object({ page: z.number(), pageSize: z.number(), total: z.number() }),
          }),
        },
      },
    },
    async ({ query }) => {
      const { applications, total } = await listApplications(db, query);
      return { data: applications, meta: { page: query.page, pageSize: query.pageSize, total } };
    },
  );

  app.get(
    "/admin/applications/:id",
    {
      onRequest: reviewer,
      schema: { ...shared, summary: "One application with notes and history", params, response },
    },
    async (request) => load(request.params.id),
  );

  app.post(
    "/admin/applications/:id/start-review",
    { onRequest: reviewer, schema: { ...shared, summary: "Start the review", params, response } },
    async (request) => {
      await startReview(db, request, request.params.id);
      return load(request.params.id);
    },
  );

  app.post(
    "/admin/applications/:id/notes",
    {
      onRequest: reviewer,
      schema: {
        ...shared,
        summary: "Add an internal note",
        params,
        body: reviewTextSchema,
        response,
      },
    },
    async (request) => {
      await addNote(db, request, request.params.id, request.body.text);
      return load(request.params.id);
    },
  );

  app.post(
    "/admin/applications/:id/request-info",
    {
      onRequest: reviewer,
      schema: {
        ...shared,
        summary: "Ask the applicant for more information",
        params,
        body: reviewTextSchema,
        response,
      },
    },
    async (request) => {
      await requestInfo(db, request, request.params.id, request.body.text);
      return load(request.params.id);
    },
  );

  app.post(
    "/admin/applications/:id/approve",
    {
      onRequest: decider,
      schema: { ...shared, summary: "Approve, and make the applicant a tutor", params, response },
    },
    async (request) => {
      await approveApplication(db, request, request.params.id);
      return load(request.params.id);
    },
  );

  app.post(
    "/admin/applications/:id/reject",
    {
      onRequest: decider,
      schema: {
        ...shared,
        summary: "Reject, with an explanation for the applicant",
        params,
        body: reviewTextSchema,
        response,
      },
    },
    async (request) => {
      await rejectApplication(db, request, request.params.id, request.body.text);
      return load(request.params.id);
    },
  );
};
