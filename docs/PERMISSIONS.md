# mschools roles and permissions

**Status:** roles and permissions are seeded in the database. The backend has the authentication, permission and ownership checks; each phase applies them to its own endpoints. The tables are described in [DATABASE_SCHEMA.md](DATABASE_SCHEMA.md).

## Role model

- There are exactly four roles: `USER`, `TUTOR`, `ADMIN` and `SUPER_ADMIN`.
- Roles are additive. Every account holds `USER`, so an approved tutor holds `USER` and `TUTOR`.
- Registration grants `USER` only. `TUTOR` is granted only by application approval.
- Only a `SUPER_ADMIN` can grant or revoke `ADMIN` and `SUPER_ADMIN`.
- The last active `SUPER_ADMIN` cannot be removed, suspended or demoted.
- Permissions are assigned to roles in the database, so finer control does not need new roles.

## Permission matrix

**Own** means the backend also checks that the record belongs to the caller. An account gets the widest access that any of its roles allows, except where a rule below says otherwise.

| Permission             | USER | TUTOR | ADMIN         | SUPER_ADMIN |
| ---------------------- | ---- | ----- | ------------- | ----------- |
| `profile.manage`       | Own  | Own   | Own           | Own         |
| `tutor.browse`         | Yes  | Yes   | Yes           | Yes         |
| `booking.create`       | Yes  | Yes   | Yes           | Yes         |
| `booking.manage`       | Own  | Own   | Yes           | Yes         |
| `application.submit`   | Yes  | No    | No            | No          |
| `application.review`   | No   | No    | Yes           | Yes         |
| `application.decide`   | No   | No    | Yes           | Yes         |
| `tutor_profile.manage` | No   | Own   | Yes           | Yes         |
| `service.manage`       | No   | Own   | Yes           | Yes         |
| `availability.manage`  | No   | Own   | Yes           | Yes         |
| `course.browse`        | Yes  | Yes   | Yes           | Yes         |
| `course.enroll`        | Yes  | Yes   | Yes           | Yes         |
| `course.manage`        | No   | Own   | Yes           | Yes         |
| `user.manage`          | No   | No    | Yes           | Yes         |
| `report.view`          | No   | No    | Yes           | Yes         |
| `audit.view`           | No   | No    | Non-sensitive | Yes         |
| `settings.manage`      | No   | No    | Limited       | Yes         |
| `admin.manage`         | No   | No    | No            | Yes         |
| `super_admin.manage`   | No   | No    | No            | Yes         |
| `permission.manage`    | No   | No    | No            | Yes         |

`admin.manage`, `super_admin.manage` and `permission.manage` are marked `super_admin_only` and cannot be given to another role.

## Rules beyond the matrix

- `application.submit` requires an account that holds only `USER`.
- Nobody can decide their own application or change their own roles.
- An `ADMIN` cannot manage an account that holds `ADMIN` or `SUPER_ADMIN`.
- An `ADMIN` can change only settings marked `admin_editable`.
- Tutors can hide and show their own profile. Only an admin can suspend a tutor profile or end the suspension, and never their own.
- A tutor cannot book their own service or enrol in their own course.
- Only an admin can hide a course or show it again, and never their own.
- Tutors see the names and progress of their students, but no contact details.
- Nobody can hold two lessons at the same time, whether learning or teaching.
- A student can have one free trial with each tutor.
- Tutors can report only an absent student. Admins can report either party.
- Students and tutors can cancel only at least 24 hours before a lesson. Admins can cancel at any time.
- Notifications are visible to their recipient only. Admins and superadmins can send announcements.
- AI features never hold a role and cannot decide applications or grant access. They have no tools and no database access, and their answers are never saved automatically.
- Only reviewers can have a CV summarized, and never their own.

## Backend checks, in order

1. **Authentication:** verify the Supabase access token. The user ID comes only from the token.
2. **Account status:** load the user from the database and reject accounts that are not `ACTIVE`.
3. **Permission:** check the caller's roles in the database, not role claims from the client.
4. **Ownership:** check the specific record. Return `404` when its existence should stay private.
5. **State:** check that the requested status transition is allowed.

Hiding something in a client is never authorization.

In code, a protected route uses `onRequest: [app.authenticate, requirePermission("...")]`. The handler then calls `assertOwner` for permissions marked **Own**, or `assertOwnerOrAdmin` where admins also have access. Roles and permissions are read on every request, so a suspension or role change applies immediately.

## Audited actions

- Application approval and rejection
- Granting or revoking a role, and changing permissions
- Account suspension and reactivation
- Platform setting changes
- Admin changes to bookings, services, profiles or courses
- Admin access to application documents, including AI summaries of a CV. These entries are sensitive, so only a superadmin sees them
- Account deletion
- Announcements
