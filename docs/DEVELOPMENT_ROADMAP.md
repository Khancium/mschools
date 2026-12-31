# mschools development roadmap

Phases run in order. Each one is reported and approved before the next begins. Full objectives are in section 21 of the [specification](IMPLEMENTATION_SPEC.md).

| Phase | Scope                                 | Status                                                 |
| ----- | ------------------------------------- | ------------------------------------------------------ |
| 0     | Project foundation                    | Done                                                   |
| 1     | Database architecture                 | Done                                                   |
| 2     | Backend foundation and authentication | Implemented and tested locally. Supabase setup pending |
| 3     | User management and profiles          | Not started                                            |
| 4     | Tutor applications and administration | Not started                                            |
| 5     | Tutor profiles and services           | Not started                                            |
| 6     | Scheduling and booking                | Not started                                            |
| 7     | Courses and learning management       | Not started                                            |
| 8     | Notifications and automation          | Not started                                            |
| 9     | AI-assisted functionality             | Not started                                            |
| 10    | Production readiness                  | Not started                                            |

Payments and video conferencing are outside the initial release.

## Next

1. Finish the Supabase development setup: add its values to `.env`, then run `pnpm db:migrate`, `pnpm db:api-login` and `pnpm db:seed`.
2. Phase 3: registration, profiles and account management, with the first web pages.
3. After the owner registers, run `pnpm db:grant-super-admin <email>`.

## Tools added later

| Tool                                                              | Phase |
| ----------------------------------------------------------------- | ----- |
| Supabase Auth client, React Hook Form, TanStack Query, Playwright | 3     |
| Supabase Storage                                                  | 4     |
| Resend, n8n                                                       | 8     |
| Sentry                                                            | 10    |
