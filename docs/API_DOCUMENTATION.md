# mschools API

One Fastify backend serves the web application and the future Android and iOS applications. All of them use the same endpoints under `/api/v1`.

## Implemented endpoints

| Method | Path             | Access | Response                                    |
| ------ | ---------------- | ------ | ------------------------------------------- |
| GET    | `/api/v1/health` | Public | `200` with `{ "data": { "status": "ok" } }` |

The health endpoint shows that the process is running. It does not check the database.

## Conventions for later endpoints

These are implemented in Phase 2.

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
| 429    | Too many requests                                                  |
| 500    | Unexpected error, without internal details                         |

## Planned endpoint groups

Endpoints are documented here as each phase adds them.

| Group                                | Phase |
| ------------------------------------ | ----- |
| `/auth`                              | 2     |
| `/users`, `/profiles`, `/superadmin` | 3     |
| `/applications`, `/admin`            | 4     |
| `/tutors`, `/services`               | 5     |
| `/availability`, `/bookings`         | 6     |
| `/courses`, `/enrollments`           | 7     |
| `/notifications`                     | 8     |

## Shared client

`@mschools/api-client` is the typed client for every platform. It handles tokens, timeouts and errors, and uses no browser-only features.
