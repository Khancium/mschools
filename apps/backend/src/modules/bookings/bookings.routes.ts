import {
  BOOKING_CANCELLATION_REASONS,
  BOOKING_PARTIES,
  BOOKING_STATUSES,
} from "@mschools/constants";
import type { Database } from "@mschools/database";
import type { Booking, BookingSummary } from "@mschools/types";
import {
  adminBookingListQuerySchema,
  bookingListQuerySchema,
  cancelBookingSchema,
  createBookingSchema,
  noShowSchema,
  uuidSchema,
} from "@mschools/validation";
import type { FastifyRequest } from "fastify";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import { currentAccount } from "../../middleware/authenticate.js";
import { requirePermission, requireRole } from "../../middleware/authorize.js";
import { notFound } from "../../utils/errors.js";
import { findBooking, listAllBookings, listOwnBookings } from "./bookings.repository.js";
import { cancelBooking, completeBooking, createBooking, reportNoShow } from "./bookings.service.js";

const instant = z.iso.datetime();
const summarySchema = z.object({
  id: z.uuid(),
  bookingNumber: z.number(),
  status: z.enum(BOOKING_STATUSES),
  startsAt: instant,
  endsAt: instant,
  durationMinutes: z.number(),
  serviceTitle: z.string(),
  studentName: z.string(),
  tutorName: z.string(),
}) satisfies z.ZodType<BookingSummary>;

const bookingSchema = summarySchema.extend({
  viewer: z.enum([...BOOKING_PARTIES, "ADMIN"]),
  tutorSlug: z.string(),
  studentNote: z.string().nullable(),
  currency: z.string(),
  studentPriceMinor: z.number(),
  basePriceMinor: z.number().nullable(),
  cancellationReason: z.enum(BOOKING_CANCELLATION_REASONS).nullable(),
  cancellationNote: z.string().nullable(),
  noShowParty: z.enum(BOOKING_PARTIES).nullable(),
  cancelUntil: instant,
  actions: z.object({ cancel: z.boolean(), complete: z.boolean(), reportNoShow: z.boolean() }),
  events: z.array(
    z.object({
      id: z.uuid(),
      toStatus: z.enum(BOOKING_STATUSES),
      actorName: z.string().nullable(),
      createdAt: instant,
    }),
  ),
}) satisfies z.ZodType<Booking>;

const page = z.object({
  data: z.array(summarySchema),
  meta: z.object({ page: z.number(), pageSize: z.number(), total: z.number() }),
});

export const bookingRoutes: FastifyPluginAsyncZod<{ db: Database }> = async (app, { db }) => {
  const shared = { tags: ["bookings"], security: [{ bearerAuth: [] }] };
  const onRequest = [app.authenticate, requirePermission("booking.manage")];

  const load = async (request: FastifyRequest, id: string) => {
    const booking = await findBooking(db, currentAccount(request), id);
    if (!booking) throw notFound("Booking not found");
    return { data: booking };
  };

  app.post(
    "/bookings",
    {
      onRequest: [app.authenticate, requirePermission("booking.create")],
      schema: {
        ...shared,
        summary: "Book a free slot. The booking is confirmed at once",
        body: createBookingSchema,
        response: { 201: z.object({ data: bookingSchema }) },
      },
    },
    async (request, reply) => {
      const id = await createBooking(db, request, request.body);
      return reply.status(201).send(await load(request, id));
    },
  );

  app.get(
    "/bookings",
    {
      onRequest,
      schema: {
        ...shared,
        summary: "The caller's lessons, as a student or as a tutor",
        querystring: bookingListQuerySchema,
        response: { 200: page },
      },
    },
    async (request) => {
      const { query } = request;
      const { bookings, total } = await listOwnBookings(db, currentAccount(request).id, query);
      return { data: bookings, meta: { page: query.page, pageSize: query.pageSize, total } };
    },
  );

  app.get(
    "/admin/bookings",
    {
      onRequest: [...onRequest, requireRole("ADMIN", "SUPER_ADMIN")],
      schema: {
        ...shared,
        tags: ["admin"],
        summary: "All bookings, latest lesson first",
        querystring: adminBookingListQuerySchema,
        response: { 200: page },
      },
    },
    async ({ query }) => {
      const { bookings, total } = await listAllBookings(db, query);
      return { data: bookings, meta: { page: query.page, pageSize: query.pageSize, total } };
    },
  );

  const one = {
    ...shared,
    params: z.object({ id: uuidSchema }),
    response: { 200: z.object({ data: bookingSchema }) },
  };

  app.get(
    "/bookings/:id",
    { onRequest, schema: { ...one, summary: "One booking with its history" } },
    async (request) => load(request, request.params.id),
  );

  app.post(
    "/bookings/:id/cancel",
    { onRequest, schema: { ...one, summary: "Cancel a lesson", body: cancelBookingSchema } },
    async (request) => {
      await cancelBooking(db, request, request.params.id, request.body);
      return load(request, request.params.id);
    },
  );

  app.post(
    "/bookings/:id/complete",
    { onRequest, schema: { ...one, summary: "Mark a lesson as completed" } },
    async (request) => {
      await completeBooking(db, request, request.params.id);
      return load(request, request.params.id);
    },
  );

  app.post(
    "/bookings/:id/no-show",
    { onRequest, schema: { ...one, summary: "Report who did not attend", body: noShowSchema } },
    async (request) => {
      await reportNoShow(db, request, request.params.id, request.body.party);
      return load(request, request.params.id);
    },
  );
};
