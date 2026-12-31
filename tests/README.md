# End-to-end tests

Playwright tests for complete user journeys. Run them with `pnpm e2e`, after `pnpm db:up`. They build the web app into its own folder, so `pnpm dev` can keep running.

Everything runs locally: a throwaway database, the real backend and the real web app. `supabase-stub.ts` stands in for Supabase sign-in and file storage, so no emails are sent and the Supabase project is not touched.

Unit and integration tests sit next to the code they cover.
