# mschools development roadmap

Phases run in order. Each one is reported and approved before the next begins. Full objectives are in section 21 of the [specification](IMPLEMENTATION_SPEC.md).

| Phase | Scope                                 | Status                                  |
| ----- | ------------------------------------- | --------------------------------------- |
| 0     | Project foundation                    | Done                                    |
| 1     | Database architecture                 | Done                                    |
| 2     | Backend foundation and authentication | Done, awaiting merge                    |
| 3     | User management and profiles          | Implemented and tested, awaiting review |
| 4     | Tutor applications and administration | Not started                             |
| 5     | Tutor profiles and services           | Not started                             |
| 6     | Scheduling and booking                | Not started                             |
| 7     | Courses and learning management       | Not started                             |
| 8     | Notifications and automation          | Not started                             |
| 9     | AI-assisted functionality             | Not started                             |
| 10    | Production readiness                  | Not started                             |

Payments and video conferencing are outside the initial release.

## Next

1. In Supabase, allow the web application's address under Authentication > URL Configuration.
2. After the owner registers, run `pnpm db:grant-super-admin <email>`.
3. Phase 4: tutor applications, document uploads, profile pictures, and the admin and superadmin dashboards.

## Tools added later

| Tool             | Phase |
| ---------------- | ----- |
| Supabase Storage | 4     |
| Resend, n8n      | 8     |
| Sentry           | 10    |
