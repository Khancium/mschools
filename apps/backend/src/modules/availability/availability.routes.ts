import { AVAILABILITY_EXCEPTION_TYPES } from "@mschools/constants";
import type { Database } from "@mschools/database";
import type { TutorAvailability } from "@mschools/types";
import {
  availabilityExceptionSchema,
  availabilitySchema,
  slotQuerySchema,
  uuidSchema,
} from "@mschools/validation";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import { requirePermission } from "../../middleware/authorize.js";
import { notFound } from "../../utils/errors.js";
import { findOffer } from "../bookings/offers.js";
import {
  addException,
  findSlots,
  getAvailability,
  removeException,
  saveAvailability,
} from "./availability.service.js";

const responseSchema = z.object({
  timeZone: z.string(),
  bufferMinutes: z.number(),
  minNoticeMinutes: z.number(),
  maxAdvanceDays: z.number(),
  weekly: z.array(
    z.object({ weekday: z.number(), startMinute: z.number(), endMinute: z.number() }),
  ),
  exceptions: z.array(
    z.object({
      id: z.uuid(),
      type: z.enum(AVAILABILITY_EXCEPTION_TYPES),
      startsAt: z.iso.datetime(),
      endsAt: z.iso.datetime(),
      reason: z.string().nullable(),
    }),
  ),
}) satisfies z.ZodType<TutorAvailability>;

export const availabilityRoutes: FastifyPluginAsyncZod<{ db: Database }> = async (app, { db }) => {
  app.get(
    "/slots",
    {
      schema: {
        tags: ["availability"],
        summary: "Start times that can be booked for a lesson length of a service",
        querystring: slotQuerySchema,
        response: { 200: z.object({ data: z.array(z.iso.datetime()) }) },
      },
    },
    async ({ query }) => {
      const offer = await findOffer(db, query.durationId);
      if (!offer) throw notFound("This lesson is no longer offered");
      const slots = await findSlots(db, offer.tutor, offer.duration.durationMinutes, {
        start: Date.parse(query.from),
        end: Date.parse(query.to),
      });
      return { data: slots.map((slot) => new Date(slot).toISOString()) };
    },
  );

  const params = z.object({ id: uuidSchema });
  const shared = {
    tags: ["availability"],
    security: [{ bearerAuth: [] }],
    params,
    response: { 200: z.object({ data: responseSchema }) },
  };
  const onRequest = [app.authenticate, requirePermission("availability.manage")];

  app.get(
    "/tutor-profiles/:id/availability",
    { onRequest, schema: { ...shared, summary: "Weekly times, rules and planned changes" } },
    async (request) => ({ data: await getAvailability(db, request, request.params.id) }),
  );

  app.put(
    "/tutor-profiles/:id/availability",
    {
      onRequest,
      schema: { ...shared, summary: "Replace weekly times and rules", body: availabilitySchema },
    },
    async (request) => {
      await saveAvailability(db, request, request.params.id, request.body);
      return { data: await getAvailability(db, request, request.params.id) };
    },
  );

  app.post(
    "/tutor-profiles/:id/availability-exceptions",
    {
      onRequest,
      schema: {
        ...shared,
        summary: "Add time off or an extra opening",
        body: availabilityExceptionSchema,
      },
    },
    async (request) => {
      await addException(db, request, request.params.id, request.body);
      return { data: await getAvailability(db, request, request.params.id) };
    },
  );

  app.delete(
    "/tutor-profiles/:id/availability-exceptions/:exceptionId",
    {
      onRequest,
      schema: {
        ...shared,
        summary: "Remove time off or an extra opening",
        params: params.extend({ exceptionId: uuidSchema }),
      },
    },
    async (request) => {
      const { id, exceptionId } = request.params;
      await removeException(db, request, id, exceptionId);
      return { data: await getAvailability(db, request, id) };
    },
  );
};
