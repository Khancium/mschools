# mschools development roadmap

Phases run in order. Each one is reported and approved before the next begins. Full objectives are in section 21 of the [specification](IMPLEMENTATION_SPEC.md).

| Phase | Scope                                 | Status          |
| ----- | ------------------------------------- | --------------- |
| 0     | Project foundation                    | Done            |
| 1     | Database architecture                 | Done            |
| 2     | Backend foundation and authentication | Done            |
| 3     | User management and profiles          | Done            |
| 4     | Tutor applications and administration | Done            |
| 5     | Tutor profiles and services           | Done            |
| 6     | Scheduling and booking                | Done            |
| 7     | Courses and learning management       | Done            |
| 8     | Notifications and automation          | Done            |
| 9     | AI-assisted functionality             | Postponed       |
| 10    | Production readiness                  | Awaiting review |

Payments and video conferencing are outside the initial release.

## Next

Phase 10 is the last phase. Phase 9 was built on the branch `phase-9-ai-assistance` and postponed, so `main` contains no AI.

## Known issues

- `pnpm audit` reports one moderate issue in an old `esbuild` that `drizzle-kit` uses on developers' computers. It affects a development server that this project does not start, and nothing that is deployed.
- `pnpm audit --prod` reports one moderate and one low issue in `glob`. It belongs to a build tool that `@sentry/node` installs and the backend never uses. Update Sentry when a corrected version is available.

## Tools added later

| Tool             | Phase |
| ---------------- | ----- |
| Supabase Storage | 4     |
| Resend, n8n      | 8     |
| Sentry           | 10    |
