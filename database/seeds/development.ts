import type { Role } from "@mschools/constants";
import { eq } from "drizzle-orm";
import type { Database } from "../client.ts";
import * as s from "../schema/index.ts";

export const devIds = {
  student: "00000000-0000-4000-8000-000000000001",
  tutor: "00000000-0000-4000-8000-000000000002",
  admin: "00000000-0000-4000-8000-000000000003",
  superAdmin: "00000000-0000-4000-8000-000000000004",
  application: "00000000-0000-4000-8000-000000000010",
  service: "00000000-0000-4000-8000-000000000020",
  duration: "00000000-0000-4000-8000-000000000021",
};

const accounts: [id: string, name: string, roles: Role[]][] = [
  [devIds.student, "Sample Student", ["USER"]],
  [devIds.tutor, "Sample Tutor", ["USER", "TUTOR"]],
  [devIds.admin, "Sample Admin", ["USER", "ADMIN"]],
  [devIds.superAdmin, "Sample Superadmin", ["USER", "SUPER_ADMIN"]],
];

/** Sample records for local work. They have no Supabase login. */
export async function seedDevelopment(db: Database) {
  await db.transaction(async (tx) => {
    const added = await tx
      .insert(s.users)
      .values(
        accounts.map(([id, name]) => ({
          id,
          email: `${name.toLowerCase().replace(" ", ".")}@example.com`,
        })),
      )
      .onConflictDoNothing()
      .returning({ id: s.users.id });
    if (added.length === 0) return;

    await tx.insert(s.userProfiles).values(
      accounts.map(([userId, fullName]) => ({
        userId,
        fullName,
        countryCode: "PK",
        preferredLanguage: "en",
        timeZone: "Asia/Karachi",
      })),
    );
    await tx
      .insert(s.userRoles)
      .values(accounts.flatMap(([userId, , roles]) => roles.map((role) => ({ userId, role }))));

    const now = new Date();
    await tx.insert(s.tutorApplications).values({
      id: devIds.application,
      userId: devIds.tutor,
      status: "APPROVED",
      fullName: "Sample Tutor",
      dateOfBirth: "1990-01-01",
      submittedAt: now,
      decidedAt: now,
      decidedBy: devIds.admin,
    });
    await tx.insert(s.tutorProfiles).values({
      userId: devIds.tutor,
      applicationId: devIds.application,
      slug: "sample-tutor",
      timeZone: "Asia/Karachi",
      bufferMinutes: 10,
    });

    const [category] = await tx
      .select({ id: s.serviceCategories.id })
      .from(s.serviceCategories)
      .where(eq(s.serviceCategories.slug, "individual-lessons"));
    if (!category) throw new Error("Run the reference seed first");
    await tx.insert(s.tutorServices).values({
      id: devIds.service,
      tutorId: devIds.tutor,
      categoryId: category.id,
      title: "Individual English lesson",
      description: "Sample service for development.",
      isActive: true,
    });
    await tx.insert(s.serviceDurations).values({
      id: devIds.duration,
      serviceId: devIds.service,
      durationMinutes: 60,
      basePriceMinor: 2000,
    });
  });
}
