# mschools development roadmap

Phases run in order. Each one is reported and approved before the next begins. Full objectives are in section 21 of the [specification](IMPLEMENTATION_SPEC.md).

| Phase | Scope                                 | Status                                          |
| ----- | ------------------------------------- | ----------------------------------------------- |
| 0     | Project foundation                    | Done                                            |
| 1     | Database architecture                 | Implemented and tested locally, awaiting review |
| 2     | Backend foundation and authentication | Not started                                     |
| 3     | User management and profiles          | Not started                                     |
| 4     | Tutor applications and administration | Not started                                     |
| 5     | Tutor profiles and services           | Not started                                     |
| 6     | Scheduling and booking                | Not started                                     |
| 7     | Courses and learning management       | Not started                                     |
| 8     | Notifications and automation          | Not started                                     |
| 9     | AI-assisted functionality             | Not started                                     |
| 10    | Production readiness                  | Not started                                     |

Payments and video conferencing are outside the initial release.

## Next: Phase 2

1. Create the Supabase development project and add its credentials to `.env`.
2. Apply the migrations and reference seed to it, and give `mschools_api` a login.
3. Connect the backend to the database.
4. Add token verification, authorization, request validation and error handling.
5. Add a one-off audited script that grants the first `SUPER_ADMIN`.

## Tools added later

| Tool                                          | Phase |
| --------------------------------------------- | ----- |
| Supabase Auth, API reference generation, CORS | 2     |
| React Hook Form, TanStack Query, Playwright   | 3     |
| Supabase Storage                              | 4     |
| Resend, n8n                                   | 8     |
| Sentry                                        | 10    |
