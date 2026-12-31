import {
  type Database,
  serviceDurations,
  type Transaction,
  tutorProfiles,
  tutorServices,
  users,
} from "@mschools/database";
import { and, eq, isNull } from "drizzle-orm";

/** A lesson length that students can book now, with its service and tutor. */
export async function findOffer(db: Database | Transaction, durationId: string) {
  const [offer] = await db
    .select({ duration: serviceDurations, service: tutorServices, tutor: tutorProfiles })
    .from(serviceDurations)
    .innerJoin(tutorServices, eq(tutorServices.id, serviceDurations.serviceId))
    .innerJoin(tutorProfiles, eq(tutorProfiles.userId, tutorServices.tutorId))
    .innerJoin(users, eq(users.id, tutorProfiles.userId))
    .where(
      and(
        eq(serviceDurations.id, durationId),
        eq(serviceDurations.isActive, true),
        eq(tutorServices.isActive, true),
        isNull(tutorServices.archivedAt),
        eq(tutorProfiles.status, "ACTIVE"),
        eq(users.status, "ACTIVE"),
      ),
    );
  return offer;
}
