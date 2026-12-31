# mschools API

One Fastify backend serves the web application and the future Android and iOS applications. All of them use the same endpoints under `/api/v1`.

## Implemented endpoints

| Method | Path                   | Access    | Response                                              |
| ------ | ---------------------- | --------- | ----------------------------------------------------- |
| GET    | `/api/v1/health`       | Public    | The process is running                                |
| GET    | `/api/v1/health/ready` | Public    | The database is reachable, otherwise `503`            |
| GET    | `/api/v1/openapi.json` | Public    | OpenAPI description, generated from the route schemas |
| GET    | `/api/v1/auth/me`      | Signed in | Account ID, email, roles and permissions              |

Import `openapi.json` into Postman or Bruno to try the API.

## Authentication

Clients sign in with Supabase Auth and send its access token to the backend. The backend checks the signature against the project's public keys, along with the issuer, audience and expiry. Only asymmetric signing keys (ES256 or RS256) are accepted, so the Supabase project must not use the legacy shared JWT secret.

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

| Group                                              | Phase |
| -------------------------------------------------- | ----- |
| Registration, `/users`, `/profiles`, `/superadmin` | 3     |
| `/applications`, `/admin`                          | 4     |
| `/tutors`, `/services`                             | 5     |
| `/availability`, `/bookings`                       | 6     |
| `/courses`, `/enrollments`                         | 7     |
| `/notifications`                                   | 8     |

## Shared client

`@mschools/api-client` is the typed client for every platform. It handles tokens, timeouts and errors, and uses no browser-only features.
