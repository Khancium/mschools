# mschools API

One Fastify backend serves the web application and the future Android and iOS applications. All of them use the same endpoints under `/api/v1`.

## Implemented endpoints

| Method      | Path                                                              | Access                  | Response                                                                                       |
| ----------- | ----------------------------------------------------------------- | ----------------------- | ---------------------------------------------------------------------------------------------- |
| GET         | `/api/v1/health`                                                  | Public                  | The process is running                                                                         |
| GET         | `/api/v1/health/ready`                                            | Public                  | The database is reachable, otherwise `503`                                                     |
| GET         | `/api/v1/openapi.json`                                            | Public                  | OpenAPI description, generated from the route schemas                                          |
| GET         | `/api/v1/languages`                                               | Public                  | Languages that users can choose                                                                |
| GET         | `/api/v1/specializations`                                         | Public                  | Teaching specializations                                                                       |
| GET         | `/api/v1/service-categories`                                      | Public                  | Categories of tutoring services                                                                |
| GET         | `/api/v1/tutors`                                                  | Public                  | Tutors with an active service. Filters: `search`, `language`, `specializationId`, `categoryId` |
| GET         | `/api/v1/tutors/:slug`                                            | Public                  | A public profile with services and student prices                                              |
| GET         | `/api/v1/pricing/quote`                                           | Public                  | The student price for a `basePriceMinor`                                                       |
| GET, PUT    | `/api/v1/tutor-profiles/:id`                                      | Tutor or admin          | The complete profile. The ID is the tutor's account ID                                         |
| PUT         | `/api/v1/tutor-profiles/:id/status`                               | Tutor or admin          | `ACTIVE`, `HIDDEN`, or `SUSPENDED` for admins                                                  |
| GET, POST   | `/api/v1/tutor-profiles/:id/services`                             | Tutor or admin          | Lists or adds services, with base and student prices                                           |
| PUT, DELETE | `/api/v1/services/:id`                                            | Tutor or admin          | Replaces or archives a service                                                                 |
| GET, PUT    | `/api/v1/tutor-profiles/:id/availability`                         | Tutor or admin          | Weekly times, booking rules and upcoming exceptions                                            |
| POST        | `/api/v1/tutor-profiles/:id/availability-exceptions`              | Tutor or admin          | Adds time off or an extra opening                                                              |
| DELETE      | `/api/v1/tutor-profiles/:id/availability-exceptions/:exceptionId` | Tutor or admin          | Removes an exception                                                                           |
| GET         | `/api/v1/slots`                                                   | Public                  | Start times that can be booked. Needs `durationId`, `from` and `to`, at most 35 days apart     |
| POST        | `/api/v1/bookings`                                                | `booking.create`        | Books a lesson, which is confirmed at once                                                     |
| GET         | `/api/v1/bookings`                                                | `booking.manage`        | The caller's lessons, with `role`, `period` and paging                                         |
| GET         | `/api/v1/bookings/:id`                                            | Student, tutor or admin | One lesson with its history and the `actions` open to the caller                               |
| POST        | `/api/v1/bookings/:id/cancel`                                     | Student, tutor or admin | Cancels, with `reason` and `note`                                                              |
| POST        | `/api/v1/bookings/:id/complete`                                   | Tutor or admin          | Marks a lesson that has ended as completed                                                     |
| POST        | `/api/v1/bookings/:id/no-show`                                    | Tutor or admin          | Reports who did not attend, with `party`                                                       |
| GET         | `/api/v1/admin/bookings`                                          | `report.view`           | All bookings, with `search`, `status` and paging                                               |
| GET         | `/api/v1/course-categories`                                       | Public                  | Categories of courses                                                                          |
| GET         | `/api/v1/courses`                                                 | Public                  | Published courses. Filters: `search`, `language`, `level`, `categoryId`                        |
| GET         | `/api/v1/courses/:slug`                                           | Public                  | A published course with its outline, without lesson content                                    |
| GET, POST   | `/api/v1/tutor-profiles/:id/courses`                              | Tutor or admin          | Lists a tutor's courses, or starts a draft                                                     |
| GET, PUT    | `/api/v1/managed-courses/:id`                                     | Tutor or admin          | The whole course for editing, or replaces its details                                          |
| PUT         | `/api/v1/managed-courses/:id/status`                              | Tutor or admin          | `PUBLISHED` or `ARCHIVED`                                                                      |
| PUT, DELETE | `/api/v1/managed-courses/:id/cover`                               | Tutor or admin          | Replaces or removes the cover                                                                  |
| POST        | `/api/v1/managed-courses/:id/modules`                             | Tutor or admin          | Adds a module                                                                                  |
| GET         | `/api/v1/managed-courses/:id/enrollments`                         | Tutor or admin          | Students with their progress                                                                   |
| PUT, DELETE | `/api/v1/course-modules/:id`                                      | Tutor or admin          | Renames or archives a module                                                                   |
| PUT         | `/api/v1/course-modules/:id/position`                             | Tutor or admin          | Moves a module. The first `position` is 1                                                      |
| POST        | `/api/v1/course-modules/:id/lessons`                              | Tutor or admin          | Adds a lesson                                                                                  |
| PUT, DELETE | `/api/v1/course-lessons/:id`                                      | Tutor or admin          | Replaces or archives a lesson                                                                  |
| PUT         | `/api/v1/course-lessons/:id/position`                             | Tutor or admin          | Moves a lesson within its module                                                               |
| POST        | `/api/v1/course-lessons/:id/links`                                | Tutor or admin          | Adds a video link or another https address                                                     |
| POST        | `/api/v1/course-lessons/:id/files`                                | Tutor or admin          | Uploads a file, with `type` and `title` in the query                                           |
| DELETE      | `/api/v1/course-resources/:id`                                    | Tutor or admin          | Removes a link or file                                                                         |
| PUT         | `/api/v1/enrollments/:id/access`                                  | Tutor or admin          | Removes a student's access, or gives it back, with `hasAccess`                                 |
| GET, POST   | `/api/v1/enrollments`                                             | `course.enroll`         | The caller's courses, or enrols with `courseId`                                                |
| GET, DELETE | `/api/v1/enrollments/:id`                                         | Student                 | One course with progress, or leaves it                                                         |
| PUT         | `/api/v1/enrollments/:id/lessons/:lessonId`                       | Student                 | Marks a lesson, with `isCompleted`                                                             |
| GET         | `/api/v1/course-lessons/:id`                                      | People with access      | The content of a lesson                                                                        |
| POST        | `/api/v1/course-resources/:id/link`                               | People with access      | A link to a file that works for one hour                                                       |
| GET         | `/api/v1/admin/courses`                                           | Admin                   | All courses, with `search`, `status` and paging                                                |
| PUT         | `/api/v1/admin/courses/:id/moderation`                            | Admin                   | Hides a course with a `reason`, or shows it again with `null`                                  |
| POST        | `/api/v1/auth/register`                                           | Valid token             | Creates the account. The email comes from the token                                            |
| GET         | `/api/v1/auth/me`                                                 | Signed in               | Account ID, email, roles and permissions                                                       |
| GET, PATCH  | `/api/v1/profiles/me`                                             | Signed in               | The caller's profile                                                                           |
| PUT, DELETE | `/api/v1/profiles/me/avatar`                                      | Signed in               | Replaces or removes the profile picture                                                        |
| GET         | `/api/v1/applications/me`                                         | Signed in               | The caller's latest application, or `null`                                                     |
| POST        | `/api/v1/applications`                                            | `application.submit`    | Starts a draft                                                                                 |
| PATCH       | `/api/v1/applications/:id`                                        | Applicant               | Saves part of a draft                                                                          |
| POST        | `/api/v1/applications/:id/submit`                                 | Applicant               | Submits a complete draft                                                                       |
| POST        | `/api/v1/applications/:id/withdraw`                               | Applicant               | Withdraws an open application                                                                  |
| POST        | `/api/v1/applications/:id/info-response`                          | Applicant               | Answers the reviewer's question, with `text`                                                   |
| POST        | `/api/v1/applications/:id/documents`                              | Applicant               | Uploads a file, with `type` and `filename` in the query                                        |
| DELETE      | `/api/v1/applications/:id/documents/:documentId`                  | Applicant               | Removes a file from a draft                                                                    |
| POST        | `/api/v1/applications/documents/:id/link`                         | Applicant or reviewer   | A download link that works for 60 seconds                                                      |
| GET         | `/api/v1/users/me/overview`                                       | Signed in               | Counts for the dashboard                                                                       |
| DELETE      | `/api/v1/users/me`                                                | Signed in               | Deletes the account and erases personal data                                                   |
| GET         | `/api/v1/notifications`                                           | Signed in               | The caller's notifications, with `filter` (`all` or `unread`) and paging                       |
| POST        | `/api/v1/notifications/:id/read`                                  | Recipient               | Marks one as read                                                                              |
| POST        | `/api/v1/notifications/read-all`                                  | Signed in               | Marks all as read                                                                              |
| GET, PUT    | `/api/v1/notifications/preferences`                               | Signed in               | Which optional emails the caller receives                                                      |
| POST        | `/api/v1/admin/announcements`                                     | Admin                   | Notifies `EVERYONE` or `TUTORS`, also by email with `sendEmail`                                |
| GET         | `/api/v1/ai`                                                      | Signed in               | `isEnabled` shows whether AI assistance is configured                                          |
| POST        | `/api/v1/ai/cv-summaries`                                         | `application.review`    | Summarizes the CV of an application, with `applicationId`                                      |
| POST        | `/api/v1/ai/profile-suggestions`                                  | `tutor_profile.manage`  | Suggests profile texts. Nothing is saved                                                       |
| POST        | `/api/v1/ai/tutor-recommendations`                                | Signed in               | Up to three tutors for a `goal`, each with a `reason`                                          |
| POST        | `/api/v1/ai/assistant`                                            | Signed in               | Answers a question about using the platform                                                    |
| GET         | `/api/v1/admin/users`                                             | `user.manage`           | Users, with `search`, `role`, `status` and paging                                              |
| GET         | `/api/v1/admin/users/:id`                                         | `user.manage`           | One user                                                                                       |
| POST        | `/api/v1/admin/users/:id/suspend`                                 | `user.manage`           | Suspends, with a `reason`                                                                      |
| POST        | `/api/v1/admin/users/:id/reactivate`                              | `user.manage`           | Ends a suspension                                                                              |
| GET         | `/api/v1/admin/overview`                                          | `report.view`           | Counts for the admin dashboard                                                                 |
| GET         | `/api/v1/admin/applications`                                      | `application.review`    | Submitted applications, with `search`, `status` and paging                                     |
| GET         | `/api/v1/admin/applications/:id`                                  | `application.review`    | One application with its questions, notes and history                                          |
| POST        | `/api/v1/admin/applications/:id/start-review`                     | `application.review`    | Moves it to `UNDER_REVIEW`                                                                     |
| POST        | `/api/v1/admin/applications/:id/notes`                            | `application.review`    | Adds a note that only administrators see, with `text`                                          |
| POST        | `/api/v1/admin/applications/:id/request-info`                     | `application.review`    | Asks the applicant a question, with `text`                                                     |
| POST        | `/api/v1/admin/applications/:id/approve`                          | `application.decide`    | Approves, creates the tutor profile and grants `TUTOR`                                         |
| POST        | `/api/v1/admin/applications/:id/reject`                           | `application.decide`    | Rejects, with `text` as the reason the applicant sees                                          |
| GET         | `/api/v1/admin/audit-logs`                                        | `audit.view`            | Audit history, with `action` and paging                                                        |
| GET         | `/api/v1/admin/settings`                                          | `settings.manage`       | Platform settings                                                                              |
| PUT         | `/api/v1/admin/settings/:key`                                     | `settings.manage`       | Changes a setting, with `value`                                                                |
| PUT, DELETE | `/api/v1/superadmin/users/:id/roles/:role`                        | Superadmin              | Grants or revokes `ADMIN` or `SUPER_ADMIN`                                                     |

Import `openapi.json` into Postman or Bruno to try the API.

## Authentication

Clients sign in with Supabase Auth and send its access token to the backend. The backend checks the signature against the project's public keys, along with the issuer, audience and expiry. Only asymmetric signing keys (ES256 or RS256) are accepted, so the Supabase project must not use the legacy shared JWT secret.

### Registration

1. The client signs up with Supabase Auth, which confirms the email address.
2. After the first sign-in, `/auth/me` answers `ACCOUNT_NOT_REGISTERED`.
3. The client sends the name, country, language and time zone to `/auth/register`. The account starts with the `USER` role only.

Mobile applications follow the same steps.

### Account deletion

Deletion is refused with `UPCOMING_BOOKINGS` while a lesson is planned, and with `ADMIN_ROLE_HELD` for administrators. Suspending or changing the roles of an administrator requires a superadmin, and nobody can change their own account through the administration endpoints.

## Tutor applications

`DRAFT` → `PENDING` → `UNDER_REVIEW` → `APPROVED` or `REJECTED`. The applicant can withdraw at any point before the decision, and can apply again after a withdrawal or a rejection. A user has one open application at a time.

A draft may be incomplete. Submitting checks everything, including a CV and a date of birth that makes the applicant at least 18, and lists each gap in `details`. After that the content cannot change. While a reviewer waits for an answer, the applicant can add files.

## Tutors, services and prices

A tutor appears in the search once the account and the profile are active and at least one service is active. The public profile leaves out contact details, private qualifications and the tutor's own prices.

A service has one base price for each lesson length. The backend adds the markup from `pricing.markup_bps`, 15% by default, and rounds to a whole cent with halves rounded up. A request that contains a student price or a currency is rejected. A price of 0 is a free trial, and only lessons of up to 30 minutes can have it. Removing a lesson length switches it off, so existing bookings stay valid.

## Availability and bookings

Weekly times are minutes after midnight on the tutor's clock, in the tutor's time zone, so a 10:00 lesson stays at 10:00 when the clocks change. Exceptions are sent as a local date and minute. Time off always wins over weekly times and extra openings.

Lessons start on the full or half hour of the tutor's clock. A slot is offered only if the whole lesson and the tutor's break after it are free, and if it respects the tutor's shortest notice and booking window. The backend checks all of this again when a booking is made.

A booking stores the prices of that moment. The client sends `expectedPriceMinor`, the price the student saw. It is only compared: if the price has changed since, the request fails with `PRICE_CHANGED`. A booking says nothing about payment.

Students and tutors can cancel until `cancelUntil`, 24 hours before the lesson by default. Tutors can report only an absent student, admins either party. Changing availability, or hiding a profile, does not affect lessons that are already booked.

## Courses

`DRAFT` → `PUBLISHED` → `ARCHIVED`, and an archived course can be published again. A draft can also be archived. A published course always has at least one lesson. Every change to a course returns the whole course.

A lesson holds Markdown text, links and files. Clients must not render HTML in the text. A lesson can be opened by enrolled students, the tutor of the course and administrators. A preview lesson of a published course is open to every signed-in user.

Enrolling is free, because paid enrolment needs the payment module. An enrolment says nothing about payment. Leaving a course keeps the progress for a later return. An enrolment is completed when every lesson is marked as completed. Lessons added later do not reopen it.

Archiving a course, or hiding the tutor's profile, stops new enrolments and keeps the access of current students. A course hidden by an administrator is closed to students until it is shown again.

## Notifications

The backend creates a notification in the same transaction as the event. `type` names the event, and `resource` holds the type and ID of the record it is about, so each client can open its own page for it. `title` and `body` are plain text. Clients can poll `?filter=unread&pageSize=1` and read `meta.total` for the unread count.

Emails follow separately. `bookings`, `courses` and `announcements` can be switched off; emails about the account and tutor applications cannot. The [automation guide](AUTOMATION.md) lists all events.

## AI assistance

It is optional. Clients ask `/ai` whether it is configured and leave these parts out if it is not. An answer can take a minute or more, so use a longer timeout. Every call can fail with `AI_UNAVAILABLE`, and nothing else on the platform depends on it. Label the texts as written by AI. See the [AI guide](AI_ASSISTANCE.md).

## Files

- An upload sends the file itself as the request body, with its own `Content-Type`. It is not a form upload.
- Documents: PDF, JPEG or PNG, up to 10 MB each and 10 per application. Profile pictures and course covers: JPEG, PNG or WebP, up to 2 MB.
- Course materials, up to 20 MB each and 20 per lesson: `IMAGE` as JPEG, PNG or WebP, `DOCUMENT` and `WORKSHEET` as PDF, `AUDIO` as MP3 or WAV. Videos are added as links.
- The backend checks that the content matches the declared type.
- All storage is private. Links are signed and expire, so clients must request a new one instead of storing it.

## Conventions

- Requests and responses are JSON. Field names are `camelCase`.
- Authentication uses `Authorization: Bearer <Supabase access token>`.
- Timestamps are ISO 8601 in UTC. Money is an integer in minor units with a currency code.
- The backend calculates prices. A price sent by a client is never used.

**Success:** `{ "data": ... }`

**List:** `{ "data": [...], "meta": { "page": 1, "pageSize": 20, "total": 42 } }`. Query parameters are `page` and `pageSize` (maximum 100).

**Error:** `{ "error": { "code": "SLOT_UNAVAILABLE", "message": "...", "details": ... } }`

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

| Code                                    | Meaning                                               |
| --------------------------------------- | ----------------------------------------------------- |
| `VALIDATION_ERROR`                      | Invalid input. `details` lists each field             |
| `UNAUTHENTICATED`                       | Missing, invalid or expired token                     |
| `ACCOUNT_NOT_REGISTERED`                | Valid token, but no mschools account yet              |
| `ACCOUNT_INACTIVE`                      | Suspended or deactivated account                      |
| `FORBIDDEN`                             | Missing permission                                    |
| `CONFLICT`                              | Conflicts with an existing record                     |
| `INVALID_STATUS`                        | The step is not possible in the current status        |
| `SLOT_UNAVAILABLE`                      | The time is taken or outside the tutor's availability |
| `STUDENT_BUSY`                          | The student already has a lesson at that time         |
| `TRIAL_USED`                            | The student already had a free trial with this tutor  |
| `PRICE_CHANGED`                         | The price differs from the one the student saw        |
| `CANCELLATION_TOO_LATE`                 | Less than the cancellation notice remains             |
| `LESSON_NOT_STARTED`, `LESSON_NOT_OVER` | Too early to report the outcome                       |
| `TOO_MANY_EXCEPTIONS`                   | The tutor has 100 upcoming exceptions                 |
| `COURSE_EMPTY`                          | A published course needs at least one lesson          |
| `LIMIT_REACHED`                         | Too many courses, modules, lessons or materials       |
| `NOT_ENROLLED`                          | The lesson is open to enrolled students only          |
| `ENROLLMENT_REVOKED`                    | The tutor or an administrator removed the access      |
| `AI_UNAVAILABLE`                        | AI assistance is not configured or does not answer    |
| `AI_DECLINED`                           | The AI service refused the request                    |
| `AI_LIMIT_REACHED`                      | More than 30 AI requests by the user in an hour       |

## Shared client

`@mschools/api-client` is the typed client for every platform. It handles tokens, timeouts and errors, and uses no browser-only features.
