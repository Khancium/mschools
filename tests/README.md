# End-to-end tests

Playwright tests for complete user journeys. Run them with `pnpm e2e`, after `pnpm db:up`. Stop `pnpm dev` first, because Next.js allows one development server per project.

Everything runs locally: a throwaway database, the real backend and the real web app. `auth-stub.ts` stands in for Supabase Auth, so no emails are sent and the Supabase project is not touched.

Unit and integration tests sit next to the code they cover.
