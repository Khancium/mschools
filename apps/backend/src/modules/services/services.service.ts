import { MAX_SERVICES_PER_TUTOR, SUPPORTED_CURRENCIES } from "@mschools/constants";
import {
  type Database,
  serviceCategories,
  serviceDurations,
  type Transaction,
  tutorServices,
} from "@mschools/database";
import type { TutorService } from "@mschools/types";
import type { ServiceInput } from "@mschools/validation";
import { and, asc, eq, inArray, isNull, notInArray, sql } from "drizzle-orm";
import type { FastifyRequest } from "fastify";
import { currentAccount } from "../../middleware/authenticate.js";
import { assertOwnerOrAdmin } from "../../middleware/authorize.js";
import { calculatePrice, getMarkupBps } from "../../services/pricing.js";
import { AppError, notFound } from "../../utils/errors.js";
import { changeAsTutor } from "../tutors/tutor-profile.service.js";

export const CURRENCY = SUPPORTED_CURRENCIES[0];

/** Every service that is not archived, with both prices. */
export async function listServices(
  db: Database,
  request: FastifyRequest,
  tutorId: string,
): Promise<TutorService[]> {
  assertOwnerOrAdmin(currentAccount(request), tutorId);
  const services = await db
    .select()
    .from(tutorServices)
    .where(and(eq(tutorServices.tutorId, tutorId), isNull(tutorServices.archivedAt)))
    .orderBy(asc(tutorServices.createdAt), asc(tutorServices.id));
  const durations = await db
    .select()
    .from(serviceDurations)
    .where(
      and(
        inArray(
          serviceDurations.serviceId,
          services.map(({ id }) => id),
        ),
        eq(serviceDurations.isActive, true),
      ),
    )
    .orderBy(asc(serviceDurations.durationMinutes));
  const markupBps = await getMarkupBps(db);

  return services.map((service) => ({
    id: service.id,
    categoryId: service.categoryId,
    title: service.title,
    description: service.description,
    introduction: service.introduction,
    currency: service.currency,
    isActive: service.isActive,
    durations: durations
      .filter(({ serviceId }) => serviceId === service.id)
      .map(({ id, durationMinutes, basePriceMinor }) => ({
        id,
        durationMinutes,
        basePriceMinor,
        studentPriceMinor: calculatePrice(basePriceMinor, markupBps).studentPriceMinor,
      })),
  }));
}

async function assertCategory(tx: Transaction, categoryId: string) {
  const known = await tx.$count(
    serviceCategories,
    and(eq(serviceCategories.id, categoryId), eq(serviceCategories.isActive, true)),
  );
  if (known === 0) {
    throw new AppError(400, "VALIDATION_ERROR", "The request is invalid", [
      { location: "body", path: "/categoryId", message: "Choose a category" },
    ]);
  }
}

/**
 * Bookings point to durations, so one that is no longer offered is switched off
 * instead of deleted. Bookings keep their own copy of the price.
 */
async function saveDurations(
  tx: Transaction,
  serviceId: string,
  durations: ServiceInput["durations"],
) {
  await tx
    .insert(serviceDurations)
    .values(durations.map((duration) => ({ serviceId, ...duration })))
    .onConflictDoUpdate({
      target: [serviceDurations.serviceId, serviceDurations.durationMinutes],
      set: {
        basePriceMinor: sql`excluded.base_price_minor`,
        isActive: true,
        updatedAt: new Date(),
      },
    });
  await tx
    .update(serviceDurations)
    .set({ isActive: false })
    .where(
      and(
        eq(serviceDurations.serviceId, serviceId),
        notInArray(
          serviceDurations.durationMinutes,
          durations.map(({ durationMinutes }) => durationMinutes),
        ),
      ),
    );
}

export async function createService(
  db: Database,
  request: FastifyRequest,
  tutorId: string,
  { durations, ...service }: ServiceInput,
) {
  await changeAsTutor(
    db,
    request,
    tutorId,
    { action: "service.create", resourceType: "tutor_profile" },
    async (tx) => {
      const count = await tx.$count(
        tutorServices,
        and(eq(tutorServices.tutorId, tutorId), isNull(tutorServices.archivedAt)),
      );
      if (count >= MAX_SERVICES_PER_TUTOR) {
        throw new AppError(
          409,
          "TOO_MANY_SERVICES",
          `A tutor can offer up to ${MAX_SERVICES_PER_TUTOR} services`,
        );
      }
      await assertCategory(tx, service.categoryId);
      const [created] = await tx
        .insert(tutorServices)
        .values({ ...service, tutorId, currency: CURRENCY })
        .returning({ id: tutorServices.id });
      await saveDurations(tx, created!.id, durations);
    },
  );
}

/** Finds the tutor of a service. The caller's access is checked against that tutor. */
async function changeService(
  db: Database,
  request: FastifyRequest,
  id: string,
  action: string,
  change: (tx: Transaction, service: typeof tutorServices.$inferSelect) => Promise<void>,
): Promise<string> {
  const current = and(eq(tutorServices.id, id), isNull(tutorServices.archivedAt));
  const [found] = await db
    .select({ tutorId: tutorServices.tutorId })
    .from(tutorServices)
    .where(current);
  if (!found) throw notFound("Service not found");
  await changeAsTutor(
    db,
    request,
    found.tutorId,
    { action, resourceType: "tutor_service", resourceId: id },
    async (tx) => {
      const [service] = await tx.select().from(tutorServices).where(current);
      if (!service) throw notFound("Service not found");
      await change(tx, service);
    },
  );
  return found.tutorId;
}

export const updateService = (
  db: Database,
  request: FastifyRequest,
  id: string,
  { durations, ...changes }: ServiceInput,
) =>
  changeService(db, request, id, "service.update", async (tx, service) => {
    if (changes.categoryId !== service.categoryId) await assertCategory(tx, changes.categoryId);
    await tx.update(tutorServices).set(changes).where(eq(tutorServices.id, id));
    await saveDurations(tx, id, durations);
  });

export const archiveService = (db: Database, request: FastifyRequest, id: string) =>
  changeService(db, request, id, "service.archive", async (tx) => {
    await tx
      .update(tutorServices)
      .set({ isActive: false, archivedAt: new Date() })
      .where(eq(tutorServices.id, id));
  });
