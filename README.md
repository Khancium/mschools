# mschools

An online tutoring marketplace and learning platform. The [specification](docs/IMPLEMENTATION_SPEC.md) is authoritative, and the [roadmap](docs/DEVELOPMENT_ROADMAP.md) shows current progress.

## Getting started

You need Node.js 24, pnpm 9.15 and Docker.

```sh
pnpm install
cp .env.example .env
pnpm db:up
pnpm supabase:up
pnpm db:migrate
pnpm db:api-login
pnpm db:seed:dev
pnpm storage:setup
pnpm dev
```

Before `pnpm storage:setup`, copy the publishable and the secret key that `pnpm supabase:status` shows into `.env`.

- Web: http://localhost:3000
- API: http://localhost:4000/api/v1/health

Everything runs in Docker on your computer: `pnpm db:up` starts the database of mschools, and `pnpm supabase:up` the sign-in and the file storage. The first start downloads about 1 GB or more. All emails appear at http://127.0.0.1:54324 and are never really sent. To see the admin pages, register and run `pnpm db:grant-super-admin <email>`.

The local Supabase has publicly known keys and accepts connections from your network. Use invented data only.

## Commands

| Command                                                  | Purpose                                                                     |
| -------------------------------------------------------- | --------------------------------------------------------------------------- |
| `pnpm dev`                                               | Run the web app, the backend and package watchers                           |
| `pnpm check`                                             | Lint, type-check, test and build everything                                 |
| `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build` | Run one check                                                               |
| `pnpm format`                                            | Format the code                                                             |
| `pnpm db:up`, `pnpm db:down`                             | Start or stop the local database                                            |
| `pnpm supabase:up`, `pnpm supabase:down`                 | Start or stop the local sign-in and file storage                            |
| `pnpm supabase:status`                                   | Show the local addresses and keys                                           |
| `pnpm production <command>`                              | Run a database or storage command with `.env.production`                    |
| `pnpm db:generate`                                       | Generate a migration from schema changes                                    |
| `pnpm db:migrate`                                        | Apply migrations to `DATABASE_DIRECT_URL`                                   |
| `pnpm db:api-login`                                      | Let the backend's database role sign in with the password in `DATABASE_URL` |
| `pnpm db:seed`                                           | Add reference data. Safe to rerun                                           |
| `pnpm db:seed:dev`                                       | Also add sample data. Local databases only                                  |
| `pnpm db:grant-super-admin <email>`                      | Make a registered account the first superadmin. Works once                  |
| `pnpm db:backup`                                         | Save a copy of the database in `backups/`. Needs Docker                     |
| `pnpm db:backup:check <file>`                            | Restore a copy into a temporary local database                              |
| `pnpm db:restore <file>`                                 | Restore a copy into an empty database                                       |
| `pnpm storage:setup`                                     | Create the private file storage in the Supabase project. Safe to rerun      |
| `pnpm db:test`                                           | Run the database and API integration tests. Needs `pnpm db:up`              |
| `pnpm e2e`                                               | Build the web app and run the browser tests. Needs `pnpm db:up`             |

Add `--filter @mschools/backend` after `pnpm` to run a workspace's own script.

## Structure

| Path                  | Purpose                                                |
| --------------------- | ------------------------------------------------------ |
| `apps/web`            | Next.js web application, a client of the API           |
| `apps/backend`        | Fastify API, home of all business logic                |
| `apps/mobile`         | Placeholder for the React Native applications          |
| `packages/api-client` | Typed API client for web and mobile                    |
| `packages/validation` | Shared Zod schemas                                     |
| `packages/types`      | Shared API types                                       |
| `packages/constants`  | Roles, statuses and API prefix                         |
| `packages/config`     | Shared TypeScript and ESLint configuration             |
| `database`            | Schema, migrations and seeds, used only by the backend |
| `tests`               | Browser tests of complete user journeys                |

## Rules

- Clients never access the database. ESLint blocks database imports in the web app.
- Permissions and prices are decided by the backend.
- Database changes are made only through reviewed migrations.
- Secrets stay in `.env`, which Git ignores. Values starting with `NEXT_PUBLIC_` are visible to everyone.

## Documentation

- [Database schema](docs/DATABASE_SCHEMA.md)
- [Permissions](docs/PERMISSIONS.md)
- [API](docs/API_DOCUMENTATION.md)
- [Notifications and automation](docs/AUTOMATION.md)
- [Deployment and operations](docs/DEPLOYMENT.md)
