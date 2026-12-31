import type { Role } from "@mschools/constants";
import {
  bookings,
  courseEnrollments,
  type Database,
  notifications,
  type Transaction,
  userProfiles,
  userRoles,
  users,
} from "@mschools/database";
import type { UserDetail, UserOverview, UserSummary } from "@mschools/types";
import type { UserListQuery } from "@mschools/validation";
import { and, desc, eq, exists, gt, ilike, inArray, isNull, or, sql } from "drizzle-orm";
import { escapeLike } from "../../utils/sql.js";
import { findAccount } from "../auth/auth.repository.js";

const summaryColumns = {
  id: users.id,
  email: users.email,
  fullName: userProfiles.fullName,
  status: users.status,
  roles: sql<Role[]>`array(
    select ${userRoles.role}::text from ${userRoles}
    where ${userRoles.userId} = ${users.id} order by ${userRoles.role}
  )`,
  createdAt: users.createdAt,
};

const serialize = <T extends { createdAt: Date }>(row: T) => ({
  ...row,
  createdAt: row.createdAt.toISOString(),
});

export async function listUsers(
  db: Database,
  { page, pageSize, search, role, status }: UserListQuery,
): Promise<{ users: UserSummary[]; total: number }> {
  const pattern = search && `%${escapeLike(search)}%`;
  const where = and(
    status && eq(users.status, status),
    pattern ? or(ilike(users.email, pattern), ilike(userProfiles.fullName, pattern)) : undefined,
    role &&
      exists(
        db
          .select({ one: sql`1` })
          .from(userRoles)
          .where(and(eq(userRoles.userId, users.id), eq(userRoles.role, role))),
      ),
  );
  const source = db
    .select(summaryColumns)
    .from(users)
    .innerJoin(userProfiles, eq(userProfiles.userId, users.id))
    .where(where);

  const [rows, counted] = await Promise.all([
    source
      .orderBy(desc(users.createdAt), desc(users.id))
      .limit(pageSize)
      .offset((page - 1) * pageSize),
    db
      .select({ total: sql<number>`count(*)::int` })
      .from(users)
      .innerJoin(userProfiles, eq(userProfiles.userId, users.id))
      .where(where),
  ]);
  return { users: rows.map(serialize), total: counted[0]?.total ?? 0 };
}

export async function findUserDetail(
  db: Database | Transaction,
  id: string,
): Promise<UserDetail | undefined> {
  const [row] = await db
    .select({
      ...summaryColumns,
      countryCode: userProfiles.countryCode,
      timeZone: userProfiles.timeZone,
      suspendedReason: users.suspendedReason,
    })
    .from(users)
    .innerJoin(userProfiles, eq(userProfiles.userId, users.id))
    .where(eq(users.id, id));
  return row && serialize(row);
}

/** Locks the user row, so status and role changes to one account run in turn. */
export async function lockAccount(tx: Transaction, userId: string) {
  await tx.select({ id: users.id }).from(users).where(eq(users.id, userId)).for("update");
  return findAccount(tx, userId);
}

export async function getOverview(db: Database, userId: string): Promise<UserOverview> {
  const [upcomingBookings, activeEnrollments, unreadNotifications] = await Promise.all([
    db.$count(
      bookings,
      and(
        or(eq(bookings.studentId, userId), eq(bookings.tutorId, userId)),
        inArray(bookings.status, ["PENDING_CONFIRMATION", "CONFIRMED"]),
        gt(bookings.endsAt, sql`now()`),
      ),
    ),
    db.$count(
      courseEnrollments,
      and(eq(courseEnrollments.studentId, userId), eq(courseEnrollments.status, "ACTIVE")),
    ),
    db.$count(notifications, and(eq(notifications.userId, userId), isNull(notifications.readAt))),
  ]);
  return { upcomingBookings, activeEnrollments, unreadNotifications };
}
