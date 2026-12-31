import { MAX_DOCUMENT_BYTES } from "@mschools/constants";
import type { Database } from "@mschools/database";
import {
  documentUploadQuerySchema,
  reviewTextSchema,
  saveApplicationSchema,
  uuidSchema,
} from "@mschools/validation";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import { currentAccount } from "../../middleware/authenticate.js";
import { requirePermission } from "../../middleware/authorize.js";
import { acceptFiles } from "../../middleware/file-uploads.js";
import type { FileStorage } from "../../services/file-storage.js";
import { findLatestApplication, toApplication } from "./applications.repository.js";
import { applicationSchema } from "./applications.schemas.js";
import {
  addDocument,
  answerInfoRequest,
  createApplication,
  removeDocument,
  saveApplication,
  submitApplication,
  withdrawApplication,
} from "./applications.service.js";
import { createDocumentLink } from "./review.service.js";

interface Options {
  db: Database;
  storage: FileStorage;
}

const idParams = z.object({ id: uuidSchema });
const response = { 200: z.object({ data: applicationSchema }) };
const shared = { tags: ["applications"], security: [{ bearerAuth: [] }] };

export const applicationRoutes: FastifyPluginAsyncZod<Options> = async (app, { db, storage }) => {
  acceptFiles(app);
  // "USER only" is checked when an application is created. Later steps check ownership.
  const onRequest = [app.authenticate, requirePermission("application.submit")];

  app.get(
    "/applications/me",
    {
      onRequest: app.authenticate,
      schema: {
        ...shared,
        summary: "The caller's latest tutor application, or null",
        response: { 200: z.object({ data: applicationSchema.nullable() }) },
      },
    },
    async (request) => {
      const row = await findLatestApplication(db, currentAccount(request).id);
      return { data: row ? await toApplication(db, row) : null };
    },
  );

  app.post(
    "/applications",
    {
      onRequest,
      schema: {
        ...shared,
        summary: "Start a draft application",
        response: { 201: z.object({ data: applicationSchema }) },
      },
    },
    async (request, reply) =>
      reply.status(201).send({ data: await createApplication(db, currentAccount(request)) }),
  );

  app.patch(
    "/applications/:id",
    {
      onRequest,
      schema: {
        ...shared,
        summary: "Save part of a draft",
        params: idParams,
        body: saveApplicationSchema,
        response,
      },
    },
    async (request) => ({
      data: await saveApplication(db, currentAccount(request), request.params.id, request.body),
    }),
  );

  app.post(
    "/applications/:id/submit",
    { onRequest, schema: { ...shared, summary: "Submit a draft", params: idParams, response } },
    async (request) => ({
      data: await submitApplication(db, currentAccount(request), request.params.id),
    }),
  );

  app.post(
    "/applications/:id/withdraw",
    {
      onRequest,
      schema: { ...shared, summary: "Withdraw an open application", params: idParams, response },
    },
    async (request) => ({
      data: await withdrawApplication(db, currentAccount(request), request.params.id),
    }),
  );

  app.post(
    "/applications/:id/info-response",
    {
      onRequest,
      schema: {
        ...shared,
        summary: "Answer the reviewer's open question",
        params: idParams,
        body: reviewTextSchema,
        response,
      },
    },
    async (request) => ({
      data: await answerInfoRequest(
        db,
        currentAccount(request),
        request.params.id,
        request.body.text,
      ),
    }),
  );

  app.post(
    "/applications/:id/documents",
    {
      onRequest,
      bodyLimit: MAX_DOCUMENT_BYTES,
      schema: {
        ...shared,
        summary: "Upload a document. The body is the PDF, JPEG or PNG file itself",
        params: idParams,
        querystring: documentUploadQuerySchema,
        response,
      },
    },
    async (request) => ({
      data: await addDocument(
        db,
        storage,
        currentAccount(request),
        request.params.id,
        request.query,
        request.body,
        request.headers["content-type"],
      ),
    }),
  );

  app.delete(
    "/applications/:id/documents/:documentId",
    {
      onRequest,
      schema: {
        ...shared,
        summary: "Remove a document from a draft",
        params: idParams.extend({ documentId: uuidSchema }),
        response,
      },
    },
    async (request) => {
      const { id, documentId } = request.params;
      return { data: await removeDocument(db, storage, currentAccount(request), id, documentId) };
    },
  );

  app.post(
    "/applications/documents/:id/link",
    {
      onRequest: app.authenticate,
      schema: {
        ...shared,
        summary: "Create a short-lived download link, for the applicant or a reviewer",
        params: idParams,
        response: {
          200: z.object({ data: z.object({ url: z.url(), expiresInSeconds: z.number() }) }),
        },
      },
    },
    async (request) => ({
      data: await createDocumentLink(db, storage, request, request.params.id),
    }),
  );
};
