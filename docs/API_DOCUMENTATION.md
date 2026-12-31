# mschools API

One Fastify backend serves the web application and the future Android and iOS applications. All of them use the same endpoints under `/api/v1`.

## Implemented endpoints

| Method      | Path                                       | Access        | Response                                              |
| ----------- | ------------------------------------------ | ------------- | ----------------------------------------------------- |
| GET         | `/api/v1/health`                           | Public        | The process is running                                |
| GET         | `/api/v1/health/ready`                     | Public        | The database is reachable, otherwise `503`            |
| GET         | `/api/v1/openapi.json`                     | Public        | OpenAPI description, generated from the route schemas |
| GET         | `/api/v1/languages`                        | Public        | Languages that users can choose                       |
| POST        | `/api/v1/auth/register`                    | Valid token   | Creates the account. The email comes from the token   |
| GET         | `/api/v1/auth/me`                          | Signed in     | Account ID, email, roles and permissions              |
| GET, PATCH  | `/api/v1/profiles/me`                      | Signed in     | The caller's profile                                  |
| GET         | `/api/v1/users/me/overview`                | Signed in     | Counts for the dashboard                              |
| DELETE      | `/api/v1/users/me`                         | Signed in     | Deletes the account and erases personal data          |
| GET         | `/api/v1/admin/users`                      | `user.manage` | Users, with `search`, `role`, `status` and paging     |
| GET         | `/api/v1/admin/users/:id`                  | `user.manage` | One user                                              |
| POST        | `/api/v1/admin/users/:id/suspend`          | `user.manage` | Suspends, with a `reason`                             |
| POST        | `/api/v1/admin/users/:id/reactivate`       | `user.manage` | Ends a suspension                                     |
| PUT, DELETE | `/api/v1/superadmin/users/:id/roles/:role` | Superadmin    | Grants or revokes `ADMIN` or `SUPER_ADMIN`            |

Import `openapi.json` into Postman or Bruno to try the API.

## Authentication

Clients sign in with Supabase Auth and send its access token to the backend. The backend checks the signature against the project's public keys, along with the issuer, audience and expiry. Only asymmetric signing keys (ES256 or RS256) are accepted, so the Supabase project must not use the legacy shared JWT secret.

### Registration

1. The client signs up with Supabase Auth, which confirms the email address.
2. After the first sign-in, `/auth/me` answers `ACCOUNT_NOT_REGISTERED`.
3. The client sends the name, country, language and time zone to `/auth/register`. The account starts with the `USER` role only.

Mobile applications follow the same steps.

### Account deletion

Deletion is refused with `UPCOMING_BOOKINGS` while a lesson is planned, and with `ADMIN_ROLE_HELD` for administrators. Suspending or changing the roles of an administrator requires a superadmin, and nobody can change their own account through the administration endpoints.

## Conventions

- Requests and responses are JSON. Field names are `camelCase`.
- Authentication uses `Authorization: Bearer <Supabase access token>`.
- Timestamps are ISO 8601 in UTC. Money is an integer in minor units with a currency code.
- The backend calculates prices. A price sent by a client is never used.

**Success:** `{ "data": ... }`

**List:** `{ "data": [...], "meta": { "page": 1, "pageSize": 20, "total": 42 } }`. Query parameters are `page` and `pageSize` (maximum 100).

**Error:** `{ "error": { "code": "BOOKING_CONFLICT", "message": "...", "details": ... } }`

| Status | Meaning                                                            |
| ------ | ------------------------------------------------------------------ |
| 400    | Invalid input                                                      |
| 401    | Missing or invalid token                                           |
| 403    | Not permitted, or account not active                               |
| 404    | Not found, or hidden from the caller                               |
| 409    | Conflict, such as a slot already taken or an invalid status change |
| 500    | Unexpected error, without internal details                         |
| 503    | The database or the sign-in service is unavailable                 |

Common error codes:

| Code                     | Meaning                                   |
| ------------------------ | ----------------------------------------- |
| `VALIDATION_ERROR`       | Invalid input. `details` lists each field |
| `UNAUTHENTICATED`        | Missing, invalid or expired token         |
| `ACCOUNT_NOT_REGISTERED` | Valid token, but no mschools account yet  |
| `ACCOUNT_INACTIVE`       | Suspended or deactivated account          |
| `FORBIDDEN`              | Missing permission                        |
| `CONFLICT`               | Conflicts with an existing record         |

## Planned endpoint groups

Endpoints are documented here as each phase adds them.

| Group                        | Phase |
| ---------------------------- | ----- |
| `/applications`, `/admin`    | 4     |
| `/tutors`, `/services`       | 5     |
| `/availability`, `/bookings` | 6     |
| `/courses`, `/enrollments`   | 7     |
| `/notifications`             | 8     |

## Shared client

`@mschools/api-client` is the typed client for every platform. It handles tokens, timeouts and errors, and uses no browser-only features.
