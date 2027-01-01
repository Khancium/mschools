# Deployment and operations

| Part                     | Host                                 | What is deployed                                        |
| ------------------------ | ------------------------------------ | ------------------------------------------------------- |
| Web app                  | Hostinger, a plan with web apps      | `apps/web`                                              |
| Backend and its worker   | Railway, or any host for containers  | [`apps/backend/Dockerfile`](../apps/backend/Dockerfile) |
| Database, sign-in, files | Supabase                             | Migrations from `database/migrations`                   |
| Email, events, errors    | Resend, n8n and Sentry, all optional | See [AUTOMATION.md](AUTOMATION.md) and Error monitoring |

Development uses the local Supabase, so one online project is enough. Add a second one for staging when the plan allows it. Never use production data for development.

## First deployment

### 1. Supabase

1. Use the existing project, or create one. Choose a region near the users, and the same region for the backend.
2. On your computer, create the file `.env.production` next to `.env`. Git ignores it. It needs `DATABASE_URL`, `DATABASE_DIRECT_URL`, `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` of the online project, in the form that `.env.example` describes.
3. Run `pnpm production db:migrate`, `pnpm production db:api-login`, `pnpm production db:seed` and `pnpm production storage:setup`. All can be repeated safely.
4. Under Authentication, set the Site URL to the address of the web app, and add `https://<web address>/**` to the redirect URLs.
5. Set up an SMTP server under Authentication. Supabase's own email service is for testing only and sends very few emails. A Hostinger mailbox such as `no-reply@example.com` works for the start. Its daily limit depends on the plan, so use Resend when more people register.
6. Keep email confirmation on, and turn on the protection against leaked passwords if the plan includes it.

### 2. Backend on Railway

1. Create a service from the GitHub repository. Leave the root directory empty, because the image needs the shared packages.
2. In the settings of the service, set the health check path to `/api/v1/health/ready` and the restart policy to On Failure.
3. Set the variables below, deploy, and create a public domain.

| Variable                                | Value                                                        |
| --------------------------------------- | ------------------------------------------------------------ |
| `RAILWAY_DOCKERFILE_PATH`               | `apps/backend/Dockerfile`                                    |
| `APP_URL`                               | The https address of the web app, without a slash at the end |
| `DATABASE_URL`                          | The connection as `mschools_api`, never as the owner         |
| `SUPABASE_URL`                          | The address of the project                                   |
| `SUPABASE_SERVICE_ROLE_KEY`             | The secret key                                               |
| `TRUSTED_PROXIES`                       | `1`, then check it as described below                        |
| `RESEND_API_KEY`, `EMAIL_FROM`          | Optional                                                     |
| `N8N_WEBHOOK_URL`, `N8N_WEBHOOK_SECRET` | Optional                                                     |
| `SENTRY_DSN`                            | Optional                                                     |

Do not set `DATABASE_DIRECT_URL`: the backend does not need the owner's password. `NODE_ENV` and `API_HOST` are part of the image, and Railway provides `PORT`. In production the backend refuses to start with an address that is not https, or with a database user other than `mschools_api`.

**Check `TRUSTED_PROXIES`.** Open the API from two networks, such as Wi-Fi and a phone. The `ip` in the log must be your public address each time. If it is an internal address, raise the number by one. While it is wrong, all visitors share one request limit.

### 3. Web app on Hostinger

1. In hPanel, add a website of the type Node.js web app and connect the GitHub repository, with the branch `main`.
2. Enter these build settings:

| Setting          | Value                                           |
| ---------------- | ----------------------------------------------- |
| Framework        | Next.js                                         |
| Node.js version  | 24                                              |
| Root directory   | `./`, because the app needs the shared packages |
| Build command    | `pnpm build:web`                                |
| Output directory | `apps/web/.next`                                |
| Entry file       | `apps/web/server.js`, if the form asks for one  |

3. Add these variables. Do not set `NODE_ENV`, and never add a secret key or a database address here.

| Variable                 | Value                                               |
| ------------------------ | --------------------------------------------------- |
| `NEXT_PUBLIC_API_URL`    | The https address of the backend, without `/api/v1` |
| `SUPABASE_URL`           | The address of the project                          |
| `SUPABASE_ANON_KEY`      | The publishable key. The build refuses a secret key |
| `APP_URL`                | The https address of the web app                    |
| `NEXT_PUBLIC_SENTRY_DSN` | Optional                                            |

4. Deploy, then open the public pages and sign in. If the website answers `503`, read the runtime log. If Hostinger cannot start the Next.js preset, choose the framework Other with the same values and the entry file.
5. Connect the domain. Use the same address, with or without `www`, in `APP_URL` on Railway and in Supabase, and redirect the other one to it.
6. For the API, create a custom domain such as `api.example.com` in Railway, and add the DNS records that it shows in the DNS zone of hPanel.

Hostinger does not document how it starts Next.js, or whether its CDN keeps pages. This setup was tested on a computer, not yet on Hostinger. After an update, check that the new version appears, and clear the CDN cache if it does not.

The backend cannot run on these plans: they do not support Docker or background work that is always on, which the emails and reminders need.

The values become part of the build, so deploy again after a change. The backend accepts browsers from its own `APP_URL` only, so the temporary address of Hostinger cannot use the API. To test with it, set it as `APP_URL` on Railway for that time.

### 4. First administrator

Register in the web app, then run `pnpm production db:grant-super-admin <email>`. It works once, and refuses when a superadmin exists.

## Updates

1. The checks on GitHub must pass: code, integration, browser and image.
2. If there is a new migration, run `pnpm production db:backup`, then `pnpm production db:migrate`, before the new backend starts. Migrations are never run automatically.
3. Merge to `main`. Railway and Hostinger deploy it.
4. Check `/api/v1/health/ready`, sign in, and look at the log for errors.

To go back, redeploy the previous version on Railway, and use Roll back under Deployments on Hostinger, which keeps up to two earlier versions. Migrations are not reversed, so each one must also work with the previous version of the code. See section 10 of [DATABASE_SCHEMA.md](DATABASE_SCHEMA.md).

## Backups

| Data                     | How                                                                                                                                   |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------- |
| Database                 | Supabase makes daily backups on the Pro plan and keeps them for 7 days. The Free plan has none. Point-in-time recovery costs extra    |
| Second copy              | `pnpm production db:backup`, weekly and before each migration. It needs Docker and writes to `backups/`, which Git ignores            |
| Accounts and passwords   | In Supabase Auth. Only Supabase's own backups include them                                                                            |
| CVs, pictures, materials | In Supabase Storage. No database backup includes them. Copy the buckets separately, for example with the Supabase CLI or an S3 client |

A backup contains personal data. Keep it encrypted, outside the computer that made it, and delete it after 30 days. Otherwise deleted accounts live on in old copies.

- **Check a copy:** `pnpm db:backup:check backups/<file>` restores it into a temporary local database and shows the number of rows. Do this monthly. It needs `pnpm db:up`.
- **Restore everything:** prefer Supabase's own backup, because it also holds the accounts.
- **Restore into a new project:** put its values in `.env.production`, then run `pnpm production db:restore backups/<file>` and `pnpm production db:api-login`. It refuses a database that already has tables. Users need an account with the same ID in Supabase Auth, so move those as well.

**On the Free plan of Supabase** the weekly copy is the only backup of the database, and nothing covers the accounts in Supabase Auth. The database can hold 500 MB. Supabase pauses a project with too little activity for a week, which the running backend normally prevents. Move to the Pro plan when tutors and students depend on the platform.

## Error monitoring and logs

Without Sentry, errors appear only in the log of the backend. To use it, create one project for Node.js and one for the browser, and set `SENTRY_DSN` and `NEXT_PUBLIC_SENTRY_DSN`. Set an alert for new errors there.

Reports contain the error, the code position and the pattern of the route. They contain no request contents, addresses, users or database values. The log is JSON, one line per event. It contains IP addresses, but no search terms and no database values. Every line of a request has the same `reqId`.

Errors while the web server renders a page appear in the runtime log on Hostinger only.

Let a monitoring service call `/api/v1/health/ready` every minute. It answers `503` when the database cannot be reached.

## Limits

- Each address can send 600 requests a minute, set with `REQUESTS_PER_MINUTE`. The public pages that the web server renders come from one address, so raise it if the log shows status `429` for them. Each process counts for itself.
- Sign-in attempts are limited by Supabase, under Authentication, Rate Limits.
- Each backend process uses up to 10 database connections. A query may take 30 seconds.
- Several backend processes can run at the same time. The worker shares its work between them.

A local test with 1,000 tutors, 21,000 users, 100,000 lessons and 300,000 notifications, with 10 requests at once, answered public pages and dashboards in under 0.2 seconds. The slowest was a search of all lessons that matched every user, with 0.6 seconds.

## Operational checklist

**Before the launch**

- [ ] `.env` on every developer's computer points to the local Supabase, and not to production.
- [ ] `pnpm db:seed:dev` was never run on production.
- [ ] Registration, password reset and the confirmation email work with the real addresses.
- [ ] A CV can be uploaded, and its link stops working after some minutes.
- [ ] `TRUSTED_PROXIES` was checked from two networks.
- [ ] Error monitoring, the health check alert and the backups work. One restore was tried.
- [ ] Two people can reach the accounts of every service, with two-factor sign-in.
- [ ] The markup, cancellation notice and other settings are right under Settings.
- [ ] Terms of use and a privacy policy are published. They need legal advice and are not part of this project yet.

**Every week**

- [ ] Look at new errors, failed emails and waiting tutor applications.
- [ ] Run `pnpm production db:backup` and store the copy.

**Every month**

- [ ] Run `pnpm db:backup:check` on the latest copy.
- [ ] Run `pnpm audit --prod` and install updates.
- [ ] Review the administrators and the audit log.

**If a key leaks**

1. Create a new key at the service and set it on the host. For the database, choose a new password in `DATABASE_URL` and run `pnpm production db:api-login`.
2. Revoke the old key, and check the audit log and the logs of the service.
