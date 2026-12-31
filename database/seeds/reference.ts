import type { Role } from "@mschools/constants";
import type { Database } from "../client.ts";
import * as s from "../schema/index.ts";

const everyone: Role[] = ["USER", "TUTOR", "ADMIN", "SUPER_ADMIN"];
const teaching: Role[] = ["TUTOR", "ADMIN", "SUPER_ADMIN"];
const admins: Role[] = ["ADMIN", "SUPER_ADMIN"];
const superAdmin: Role[] = ["SUPER_ADMIN"];

/** Mirrors docs/PERMISSIONS.md. Ownership limits are enforced by the backend. */
const permissions: [key: string, description: string, roles: Role[]][] = [
  ["profile.manage", "Manage own profile", everyone],
  ["tutor.browse", "Browse tutors and services", everyone],
  ["booking.create", "Book lessons", everyone],
  ["booking.manage", "Manage bookings", everyone],
  ["application.submit", "Apply as a tutor", ["USER"]],
  ["application.review", "Review tutor applications", admins],
  ["application.decide", "Approve or reject tutor applications", admins],
  ["tutor_profile.manage", "Manage tutor profiles", teaching],
  ["service.manage", "Manage tutoring services", teaching],
  ["availability.manage", "Manage tutor availability", teaching],
  ["course.browse", "Browse courses", everyone],
  ["course.enroll", "Enrol in courses", everyone],
  ["course.manage", "Manage courses", teaching],
  ["user.manage", "Manage ordinary users and tutors", admins],
  ["report.view", "View administrative reports", admins],
  ["audit.view", "View audit logs", admins],
  ["settings.manage", "Manage platform settings", admins],
  ["admin.manage", "Manage admin accounts", superAdmin],
  ["super_admin.manage", "Manage superadmin accounts", superAdmin],
  ["permission.manage", "Manage role permissions", superAdmin],
];

const languages: [code: string, name: string][] = [
  ["ar", "Arabic"],
  ["bn", "Bengali"],
  ["de", "German"],
  ["en", "English"],
  ["es", "Spanish"],
  ["fa", "Persian"],
  ["fr", "French"],
  ["hi", "Hindi"],
  ["it", "Italian"],
  ["ja", "Japanese"],
  ["ko", "Korean"],
  ["pa", "Punjabi"],
  ["ps", "Pashto"],
  ["pt", "Portuguese"],
  ["ru", "Russian"],
  ["tr", "Turkish"],
  ["ur", "Urdu"],
  ["zh", "Chinese"],
];

const lookup = (names: string[]) =>
  names.map((name) => ({ name, slug: name.toLowerCase().replaceAll(" ", "-") }));

/** Safe to rerun: existing rows, including later admin changes, are left alone. */
export async function seedReference(db: Database) {
  await db.transaction(async (tx) => {
    await tx
      .insert(s.languages)
      .values(languages.map(([code, name]) => ({ code, name })))
      .onConflictDoNothing();
    await tx
      .insert(s.serviceCategories)
      .values(
        lookup([
          "Individual lessons",
          "Conversation practice",
          "Language courses",
          "Grammar lessons",
          "Exam preparation",
          "Pronunciation training",
          "Specialized instruction",
        ]),
      )
      .onConflictDoNothing();
    await tx
      .insert(s.specializations)
      .values(lookup(["Beginners", "Children", "Business", "Academic", "Exam preparation"]))
      .onConflictDoNothing();
    await tx
      .insert(s.courseCategories)
      .values(lookup(["General language", "Grammar", "Conversation", "Exam preparation"]))
      .onConflictDoNothing();
    await tx
      .insert(s.platformSettings)
      .values([
        {
          key: "pricing.markup_bps",
          value: 1500,
          description: "Platform markup on the tutor's base price, in basis points",
        },
        {
          key: "booking.cancellation_notice_minutes",
          value: 1440,
          description: "Minimum notice for a student or tutor to cancel a lesson",
        },
      ])
      .onConflictDoNothing();

    // Map roles only for new permissions, so a rerun never restores a revoked one.
    const added = await tx
      .insert(s.permissions)
      .values(
        permissions.map(([key, description, roles]) => ({
          key,
          description,
          superAdminOnly: roles === superAdmin,
        })),
      )
      .onConflictDoNothing()
      .returning({ key: s.permissions.key });
    const addedKeys = new Set(added.map(({ key }) => key));
    const mappings = permissions
      .filter(([key]) => addedKeys.has(key))
      .flatMap(([permissionKey, , roles]) => roles.map((role) => ({ role, permissionKey })));
    if (mappings.length > 0) await tx.insert(s.rolePermissions).values(mappings);
  });
}
