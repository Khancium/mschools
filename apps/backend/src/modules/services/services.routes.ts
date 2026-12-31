import type { Database } from "@mschools/database";
import type { PriceQuote, TutorService } from "@mschools/types";
import { quoteQuerySchema, serviceSchema, uuidSchema } from "@mschools/validation";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import { requirePermission } from "../../middleware/authorize.js";
import { calculatePrice, getMarkupBps } from "../../services/pricing.js";
import {
  archiveService,
  createService,
  CURRENCY,
  listServices,
  updateService,
} from "./services.service.js";

const tutorServiceSchema = z.object({
  id: z.uuid(),
  categoryId: z.uuid(),
  title: z.string(),
  description: z.string(),
  introduction: z.string().nullable(),
  currency: z.string(),
  isActive: z.boolean(),
  durations: z.array(
    z.object({
      id: z.uuid(),
      durationMinutes: z.number(),
      basePriceMinor: z.number(),
      studentPriceMinor: z.number(),
    }),
  ),
}) satisfies z.ZodType<TutorService>;

const quoteSchema = z.object({
  basePriceMinor: z.number(),
  markupMinor: z.number(),
  studentPriceMinor: z.number(),
  currency: z.string(),
}) satisfies z.ZodType<PriceQuote>;

export const serviceRoutes: FastifyPluginAsyncZod<{ db: Database }> = async (app, { db }) => {
  const onRequest = [app.authenticate, requirePermission("service.manage")];
  const list = z.object({ data: z.array(tutorServiceSchema) });
  const shared = {
    tags: ["services"],
    security: [{ bearerAuth: [] }],
    params: z.object({ id: uuidSchema }),
  };

  app.get(
    "/pricing/quote",
    {
      schema: {
        tags: ["services"],
        summary: "What students pay for a tutor's base price",
        querystring: quoteQuerySchema,
        response: { 200: z.object({ data: quoteSchema }) },
      },
    },
    async ({ query }) => ({
      data: {
        ...calculatePrice(query.basePriceMinor, await getMarkupBps(db)),
        currency: CURRENCY,
      },
    }),
  );

  app.get(
    "/tutor-profiles/:id/services",
    {
      onRequest,
      schema: { ...shared, summary: "A tutor's services, also inactive", response: { 200: list } },
    },
    async (request) => ({ data: await listServices(db, request, request.params.id) }),
  );

  app.post(
    "/tutor-profiles/:id/services",
    {
      onRequest,
      schema: {
        ...shared,
        summary: "Add a service. Returns all services of the tutor",
        body: serviceSchema,
        response: { 201: list },
      },
    },
    async (request, reply) => {
      await createService(db, request, request.params.id, request.body);
      return reply.status(201).send({ data: await listServices(db, request, request.params.id) });
    },
  );

  app.put(
    "/services/:id",
    {
      onRequest,
      schema: {
        ...shared,
        summary: "Replace a service. Returns all services of the tutor",
        body: serviceSchema,
        response: { 200: list },
      },
    },
    async (request) => {
      const tutorId = await updateService(db, request, request.params.id, request.body);
      return { data: await listServices(db, request, tutorId) };
    },
  );

  app.delete(
    "/services/:id",
    {
      onRequest,
      schema: {
        ...shared,
        summary: "Archive a service. Returns the remaining services of the tutor",
        response: { 200: list },
      },
    },
    async (request) => {
      const tutorId = await archiveService(db, request, request.params.id);
      return { data: await listServices(db, request, tutorId) };
    },
  );
};
