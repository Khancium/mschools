# mschools database schema

**Status: implemented** in `database/schema` and `database/migrations`, tested on a local PostgreSQL 17 database, and applied to the Supabase development project.

The design has 37 tables: the 29 listed in section 16 of the [specification](IMPLEMENTATION_SPEC.md), plus 8 that its requirements imply (marked **added**).

## 1. Conventions

- PostgreSQL on Supabase. Names are `snake_case`; tables are plural.
- Primary keys are `uuid` with `gen_random_uuid()` unless stated otherwise.
- Instants are `timestamptz`, stored in UTC. Time zones are IANA names in `text`, validated by the backend.
- Money is `bigint` in integer minor units, always with a `char(3)` ISO 4217 currency. Rates are integer basis points (1500 = 15%).
- Country codes are ISO 3166-1 alpha-2 in `char(2)`.
- Files are stored as storage object paths, never as URLs.
- Mutable tables have `created_at` and `updated_at`, both `timestamptz not null default now()`. The tables below omit them. Append-only tables have only `created_at`; `user_roles`, `role_permissions` and `lesson_progress` list all their columns.
- `?` after a type means nullable. Every other column is `not null`.
- Foreign keys use `ON DELETE RESTRICT` unless marked **cascade**.
- Every foreign key column is indexed, either by an index listed here or by a plain b-tree index.

## 2. Enums

| Enum                          | Values                                                                                                                                              |
| ----------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `app_role`                    | `USER`, `TUTOR`, `ADMIN`, `SUPER_ADMIN`                                                                                                             |
| `account_status`              | `ACTIVE`, `SUSPENDED`, `DEACTIVATED`                                                                                                                |
| `application_status`          | `DRAFT`, `PENDING`, `UNDER_REVIEW`, `APPROVED`, `REJECTED`, `WITHDRAWN`                                                                             |
| `document_type`               | `CV`, `QUALIFICATION`, `SUPPORTING`, `OTHER`                                                                                                        |
| `tutor_profile_status`        | `ACTIVE`, `HIDDEN`, `SUSPENDED`                                                                                                                     |
| `language_use`                | `TEACHES`, `SPEAKS`                                                                                                                                 |
| `qualification_type`          | `EDUCATION`, `DEGREE`, `CERTIFICATION`, `PROFESSIONAL`                                                                                              |
| `availability_exception_type` | `AVAILABLE`, `UNAVAILABLE`                                                                                                                          |
| `calendar_provider`           | `GOOGLE`                                                                                                                                            |
| `calendar_connection_status`  | `ACTIVE`, `ERROR`, `REVOKED`                                                                                                                        |
| `booking_status`              | `DRAFT`, `PENDING_CONFIRMATION`, `CONFIRMED`, `CANCELLED_BY_STUDENT`, `CANCELLED_BY_TUTOR`, `CANCELLED_BY_ADMIN`, `COMPLETED`, `NO_SHOW`, `EXPIRED` |
| `booking_cancellation_reason` | `SCHEDULE_CONFLICT`, `ILLNESS`, `DISPUTE`, `POLICY`, `OTHER`                                                                                        |
| `booking_party`               | `STUDENT`, `TUTOR`                                                                                                                                  |
| `course_level`                | `BEGINNER`, `INTERMEDIATE`, `ADVANCED`, `ALL_LEVELS`                                                                                                |
| `course_status`               | `DRAFT`, `PUBLISHED`, `ARCHIVED`                                                                                                                    |
| `enrollment_status`           | `ACTIVE`, `COMPLETED`, `WITHDRAWN`, `REVOKED`                                                                                                       |
| `resource_type`               | `IMAGE`, `VIDEO_LINK`, `DOCUMENT`, `WORKSHEET`, `AUDIO`, `LINK`                                                                                     |
| `notification_channel`        | `EMAIL` (later `PUSH`, `SMS`, `WHATSAPP`)                                                                                                           |
| `delivery_status`             | `PENDING`, `SENT`, `FAILED`, `SKIPPED`                                                                                                              |

`CANCELLED_BY_ADMIN` is the only addition to the status lists in the specification. `PENDING_CONFIRMATION` is kept from the specification but not used: bookings are confirmed automatically. It is reserved for a future payment step.

## 3. Relationships

```mermaid
erDiagram
  users ||--|| user_profiles : has
  users ||--|{ user_roles : holds
  permissions ||--o{ role_permissions : granted_through
  users ||--o{ tutor_applications : submits
  tutor_applications ||--o{ tutor_documents : includes
  tutor_applications ||--o{ tutor_application_events : records
  users ||--o| tutor_profiles : becomes
  tutor_profiles ||--o{ tutor_services : offers
  tutor_services ||--|{ service_durations : priced_by
  tutor_profiles ||--o{ tutor_availability : opens
  tutor_profiles ||--o{ availability_exceptions : overrides
  users ||--o{ bookings : books
  tutor_profiles ||--o{ bookings : teaches
  service_durations ||--o{ bookings : selected_in
  bookings ||--o| booking_reservations : holds_time
  bookings ||--|{ booking_events : records
  users ||--o{ courses : creates
  courses ||--o{ course_modules : contains
  course_modules ||--o{ course_lessons : contains
  course_lessons ||--o{ course_resources : attaches
  courses ||--o{ course_enrollments : enrols
  course_enrollments ||--o{ lesson_progress : tracks
  users ||--o{ notifications : receives
  notifications ||--o{ notification_deliveries : sent_by
```

## 4. Tables

### 4.1 Accounts and roles

**`users`**: application record for a Supabase Auth identity.

| Column             | Type           | Notes                                                 |
| ------------------ | -------------- | ----------------------------------------------------- |
| `id`               | uuid           | PK. Same value as `auth.users.id`                     |
| `email`            | text?          | Copy of the Auth email. Null only after anonymisation |
| `status`           | account_status | Default `ACTIVE`                                      |
| `suspended_reason` | text?          |                                                       |
| `last_seen_at`     | timestamptz?   |                                                       |
| `anonymized_at`    | timestamptz?   |                                                       |

- Unique index on `lower(email)`. Index on `(status, created_at)`.
- Check: `email is not null or anonymized_at is not null`.
- There is deliberately no foreign key to `auth.users`: this row must survive deletion of the Auth identity.

**`user_profiles`**

| Column               | Type     | Notes                                              |
| -------------------- | -------- | -------------------------------------------------- |
| `user_id`            | uuid     | PK, FK `users`                                     |
| `full_name`          | text     |                                                    |
| `country_code`       | char(2)? | Required at registration, cleared on anonymisation |
| `city`, `phone`      | text?    | Private                                            |
| `preferred_language` | text     | FK `languages.code`                                |
| `time_zone`          | text     |                                                    |
| `avatar_path`        | text?    |                                                    |
| `preferences`        | jsonb    | Default `{}`. Display and notification preferences |

**`user_roles`**: roles are additive. Every account holds `USER`.

| Column       | Type        | Notes                              |
| ------------ | ----------- | ---------------------------------- |
| `user_id`    | uuid        | PK part, FK `users`                |
| `role`       | app_role    | PK part                            |
| `granted_by` | uuid?       | FK `users`. Null for system grants |
| `granted_at` | timestamptz | Default `now()`                    |

- Index on `(role, user_id)`.

**`permissions`** (**added**): `key` text PK, `description` text, `super_admin_only` boolean default false.

**`role_permissions`** (**added**): PK `(role, permission_key)`; `permission_key` FK `permissions`. The backend refuses to grant a `super_admin_only` permission to any other role. See [PERMISSIONS.md](PERMISSIONS.md).

### 4.2 Reference data (all added)

| Table                | Columns                                                            |
| -------------------- | ------------------------------------------------------------------ |
| `languages`          | `code` text PK (BCP 47), `name` text unique, `is_active` boolean   |
| `specializations`    | `id` uuid PK, `slug` text unique, `name` text, `is_active` boolean |
| `service_categories` | `id` uuid PK, `slug` text unique, `name` text, `is_active` boolean |
| `course_categories`  | `id` uuid PK, `slug` text unique, `name` text, `is_active` boolean |

These are deactivated instead of deleted, so existing references stay valid.

### 4.3 Tutor applications

**`tutor_applications`**

| Column                       | Type               | Notes                                                 |
| ---------------------------- | ------------------ | ----------------------------------------------------- |
| `id`                         | uuid               | PK                                                    |
| `application_number`         | bigint identity    | Unique, human-readable                                |
| `user_id`                    | uuid               | FK `users`                                            |
| `status`                     | application_status | Default `DRAFT`                                       |
| `full_name`, `city`, `phone` | text?              | Step 1                                                |
| `date_of_birth`              | date?              | Step 1. Required on submission. At least 18 years old |
| `country_code`               | char(2)?           | Step 1                                                |
| `photo_path`                 | text?              | Unused. Reviewers see the account's profile picture   |
| `teaching`                   | jsonb              | Step 2. Default `{}`                                  |
| `education`                  | jsonb              | Step 3. Default `[]`                                  |
| `preferences`                | jsonb              | Step 5. Default `{}`                                  |
| `biography`                  | text?              | Step 5                                                |
| `submitted_at`, `decided_at` | timestamptz?       |                                                       |
| `decided_by`                 | uuid?              | FK `users`                                            |
| `decision_reason`            | text?              | Shown to the applicant                                |
| `erased_at`                  | timestamptz?       | Set when personal data is erased                      |

- Partial unique index on `user_id` where status is `DRAFT`, `PENDING` or `UNDER_REVIEW`: one open application per user.
- Index on `(status, submitted_at)` for the review queue.
- Checks: every status except `DRAFT` and `WITHDRAWN` requires `submitted_at`, and `date_of_birth` unless the row was erased; `decided_by <> user_id`; `APPROVED` and `REJECTED` require `decided_at` and `decided_by`; `REJECTED` requires `decision_reason`.
- Steps 2, 3 and 5 use `jsonb` because drafts are incomplete and a submission is a snapshot, not queried data. The backend validates the full structure on submission. Approval copies it into the relational tutor tables.

**`tutor_documents`**

| Column                           | Type          | Notes                               |
| -------------------------------- | ------------- | ----------------------------------- |
| `id`                             | uuid          | PK                                  |
| `application_id`                 | uuid          | FK `tutor_applications`             |
| `type`                           | document_type |                                     |
| `storage_path`                   | text          | Unique. Private bucket              |
| `original_filename`, `mime_type` | text          |                                     |
| `size_bytes`                     | bigint        | Check `> 0`                         |
| `deleted_at`                     | timestamptz?  | Set when the stored file is removed |

**`tutor_application_notes`**: internal, never shown to the applicant. `id` PK, `application_id` FK, `author_id` FK `users`, `body` text.

**`tutor_application_info_requests`** (**added**): requests for more information. The application stays `UNDER_REVIEW`.

| Column           | Type         | Notes                   |
| ---------------- | ------------ | ----------------------- |
| `id`             | uuid         | PK                      |
| `application_id` | uuid         | FK `tutor_applications` |
| `requested_by`   | uuid         | FK `users`              |
| `message`        | text         | Shown to the applicant  |
| `response`       | text?        |                         |
| `responded_at`   | timestamptz? |                         |

- Partial unique index on `application_id` where `responded_at is null`: one open request at a time.

**`tutor_application_events`** (**added**, append-only): `id` PK, `application_id` FK, `from_status` application_status?, `to_status` application_status, `actor_id` uuid? FK `users`, `note` text?. Index on `(application_id, created_at)`.

### 4.4 Tutor profiles and services

**`tutor_profiles`**: created only by approval. Name and picture come from `user_profiles`.

| Column                                 | Type                 | Notes                                                         |
| -------------------------------------- | -------------------- | ------------------------------------------------------------- |
| `user_id`                              | uuid                 | PK, FK `users`                                                |
| `application_id`                       | uuid                 | FK `tutor_applications`, unique                               |
| `slug`                                 | text                 | Unique. Public URL                                            |
| `status`                               | tutor_profile_status | Default `ACTIVE`. Tutors set `HIDDEN`, admins set `SUSPENDED` |
| `headline`, `biography`, `methodology` | text?                |                                                               |
| `experience_years`                     | smallint?            | Check `between 0 and 80`                                      |
| `time_zone`                            | text                 | Zone in which availability is defined                         |
| `buffer_minutes`                       | smallint             | Default 0. Check `between 0 and 240`                          |
| `min_notice_minutes`                   | integer              | Default 1440. Check `>= 0`                                    |
| `max_advance_days`                     | smallint             | Default 60. Check `between 1 and 365`                         |

**`tutor_languages`**: PK `(tutor_id, language_code, use)`. `tutor_id` FK `tutor_profiles`, `language_code` FK `languages`, `use` language_use, `proficiency` text?, `dialects` text[] default `{}`. Index on `(language_code, use)` for discovery.

**`tutor_qualifications`**: `id` PK, `tutor_id` FK, `type` qualification_type, `title` text, `institution` text, `started_on` date?, `completed_on` date?, `is_public` boolean default true. Check: `completed_on >= started_on`.

**`tutor_specializations`**: PK `(tutor_id, specialization_id)`, both FKs. Index on `specialization_id`.

**`tutor_services`**

| Column                 | Type         | Notes                                                           |
| ---------------------- | ------------ | --------------------------------------------------------------- |
| `id`                   | uuid         | PK                                                              |
| `tutor_id`             | uuid         | FK `tutor_profiles`                                             |
| `category_id`          | uuid         | FK `service_categories`                                         |
| `title`, `description` | text         |                                                                 |
| `introduction`         | text?        |                                                                 |
| `currency`             | char(3)      | Default `USD`, the only launch currency. Check `~ '^[A-Z]{3}$'` |
| `is_active`            | boolean      | Default false                                                   |
| `archived_at`          | timestamptz? | Replaces deletion                                               |

- Unique `(id, tutor_id)`, the target of a composite foreign key from `bookings`.
- Index on `(category_id)` where `is_active and archived_at is null`.

**`service_durations`**: each lesson duration has its own base price.

| Column             | Type     | Notes                      |
| ------------------ | -------- | -------------------------- |
| `id`               | uuid     | PK                         |
| `service_id`       | uuid     | FK `tutor_services`        |
| `duration_minutes` | smallint | Check `between 15 and 480` |
| `base_price_minor` | bigint   | Check `>= 0`               |
| `is_active`        | boolean  | Default true               |

- Unique `(service_id, duration_minutes)` and unique `(id, service_id)`.

### 4.5 Platform settings

**`platform_settings`**: `key` text PK, `value` jsonb, `description` text, `admin_editable` boolean default false, `updated_by` uuid? FK `users`.

`admin_editable` implements the "Limited" platform configuration that the specification gives to `ADMIN`.

| Initial key                           | Value  | Admin editable |
| ------------------------------------- | ------ | -------------- |
| `pricing.markup_bps`                  | `1500` | No             |
| `booking.cancellation_notice_minutes` | `1440` | No             |

### 4.6 Scheduling

**`tutor_availability`**: weekly windows in the tutor's local time. A break is a gap between two windows.

| Column                       | Type     | Notes                                   |
| ---------------------------- | -------- | --------------------------------------- |
| `id`                         | uuid     | PK                                      |
| `tutor_id`                   | uuid     | FK `tutor_profiles`                     |
| `weekday`                    | smallint | ISO, 1 = Monday to 7 = Sunday           |
| `start_minute`, `end_minute` | smallint | Minutes after local midnight, 0 to 1440 |
| `valid_from`                 | date     | Default `current_date`                  |
| `valid_until`                | date?    | Inclusive                               |

- Checks: `end_minute > start_minute`; `valid_until >= valid_from`. A window crossing midnight is stored as two rows.
- Exclusion constraint: windows of one tutor cannot overlap on the same weekday within overlapping validity dates.

**`availability_exceptions`**: one-time openings, days off and holidays.

| Column                 | Type                        | Notes                       |
| ---------------------- | --------------------------- | --------------------------- |
| `id`                   | uuid                        | PK                          |
| `tutor_id`             | uuid                        | FK `tutor_profiles`         |
| `type`                 | availability_exception_type |                             |
| `starts_at`, `ends_at` | timestamptz                 | Check `ends_at > starts_at` |
| `reason`               | text?                       | Private                     |

- Index on `(tutor_id, starts_at)`.
- `UNAVAILABLE` always wins over weekly windows and `AVAILABLE` exceptions.

**`calendar_connections`** (optional feature): `id` PK, `user_id` FK, `provider` calendar_provider, `external_account_id` text, `calendar_id` text, `refresh_token_encrypted` bytea?, `status` calendar_connection_status, `last_synced_at` timestamptz?. Unique `(user_id, provider)`. Tokens are encrypted by the backend and removed on revocation.

**`calendar_sync_logs`** (append-only): `id` PK, `connection_id` FK **cascade**, `succeeded` boolean, `events_processed` integer, `error_code` text?. Index on `(connection_id, created_at)`.

### 4.7 Bookings

**`bookings`**: scheduling records. They hold no payment state.

| Column                 | Type                         | Notes                                                        |
| ---------------------- | ---------------------------- | ------------------------------------------------------------ |
| `id`                   | uuid                         | PK                                                           |
| `booking_number`       | bigint identity              | Unique, human-readable                                       |
| `student_id`           | uuid                         | FK `users`                                                   |
| `tutor_id`             | uuid                         | FK `tutor_profiles`                                          |
| `service_id`           | uuid                         | FK with `tutor_id` to `tutor_services (id, tutor_id)`        |
| `service_duration_id`  | uuid                         | FK with `service_id` to `service_durations (id, service_id)` |
| `status`               | booking_status               | Default `DRAFT`                                              |
| `starts_at`, `ends_at` | timestamptz                  |                                                              |
| `student_time_zone`    | text                         | Zone at the time of booking                                  |
| `student_note`         | text?                        |                                                              |
| `service_title`        | text                         | Snapshot                                                     |
| `duration_minutes`     | smallint                     | Snapshot                                                     |
| `currency`             | char(3)                      | Snapshot                                                     |
| `base_price_minor`     | bigint                       | Snapshot                                                     |
| `markup_bps`           | integer                      | Snapshot                                                     |
| `markup_minor`         | bigint                       | Snapshot                                                     |
| `student_price_minor`  | bigint                       | Snapshot                                                     |
| `cancellation_reason`  | booking_cancellation_reason? |                                                              |
| `cancellation_note`    | text?                        |                                                              |
| `no_show_party`        | booking_party?               |                                                              |

Checks:

- `student_id <> tutor_id`
- `ends_at = starts_at + duration_minutes * interval '1 minute'` and `duration_minutes > 0`
- `base_price_minor >= 0` and `markup_bps between 0 and 10000`
- `markup_minor = (base_price_minor * markup_bps + 5000) / 10000`
- `student_price_minor = base_price_minor + markup_minor`
- `cancellation_reason` is set only for the three cancelled statuses, and always for them
- `no_show_party` is set only for `NO_SHOW`, and always for it

Indexes: `(student_id, starts_at)`, `(tutor_id, starts_at)` and `(status, starts_at)`.

**`booking_reservations`**: the single place where a tutor's time is held.

| Column        | Type         | Notes                           |
| ------------- | ------------ | ------------------------------- |
| `booking_id`  | uuid         | PK, FK `bookings`               |
| `tutor_id`    | uuid         | FK `tutor_profiles`             |
| `period`      | tstzrange    | `[starts_at, ends_at + buffer)` |
| `released_at` | timestamptz? | Set on cancellation or expiry   |

```sql
exclude using gist (tutor_id with =, period with &&) where (released_at is null)
```

**`booking_events`** (append-only): `id` PK, `booking_id` FK, `from_status` booking_status?, `to_status` booking_status, `actor_id` uuid? FK `users` (null for system), `note` text?. Index on `(booking_id, created_at)`.

### 4.8 Courses

**`courses`**

| Column                 | Type          | Notes                                    |
| ---------------------- | ------------- | ---------------------------------------- |
| `id`                   | uuid          | PK                                       |
| `creator_id`           | uuid          | FK `users`                               |
| `category_id`          | uuid          | FK `course_categories`                   |
| `slug`                 | text          | Unique                                   |
| `title`, `description` | text          |                                          |
| `cover_path`           | text?         |                                          |
| `objectives`           | text[]        | Default `{}`                             |
| `level`                | course_level  |                                          |
| `language_code`        | text          | FK `languages`                           |
| `status`               | course_status | Default `DRAFT`                          |
| `published_at`         | timestamptz?  | Required when `PUBLISHED`                |
| `moderated_at`         | timestamptz?  | Set while an admin has hidden the course |
| `moderated_by`         | uuid?         | FK `users`                               |
| `moderation_reason`    | text?         |                                          |

- Index on `(category_id, language_code)` where status is `PUBLISHED`, and on `(creator_id, status)`.
- There is no price column. Paid enrolment is designed with the payment module.

**`course_modules`**: `id` PK, `course_id` FK, `title` text, `position` integer?, `archived_at` timestamptz?. Unique `(id, course_id)`.

**`course_lessons`**: `id` PK, `module_id` and `course_id` as a composite FK to `course_modules (id, course_id)`, `title` text, `content` text? (Markdown), `position` integer?, `is_preview` boolean default false, `archived_at` timestamptz?. Unique `(id, course_id)`.

For both tables, `(parent, position)` is a deferrable unique constraint so items can be reordered in one transaction. Archiving clears `position`; a check keeps the two consistent.

**`course_resources`**: `id` PK, `lesson_id` FK, `type` resource_type, `title` text, `storage_path` text?, `external_url` text?, `mime_type` text?, `size_bytes` bigint?, `position` integer. Check: exactly one of `storage_path` and `external_url` is set.

**`course_enrollments`**: `id` PK, `course_id` FK, `student_id` FK `users`, `status` enrollment_status default `ACTIVE`, `enrolled_at` timestamptz, `completed_at` timestamptz?. Unique `(course_id, student_id)` and `(id, course_id)`. Index on `(student_id, status)`.

**`lesson_progress`**: PK `(enrollment_id, lesson_id)`, `course_id` uuid, `completed_at` timestamptz. Composite FKs `(enrollment_id, course_id)` and `(lesson_id, course_id)` guarantee that the lesson belongs to the enrolled course. Course progress is calculated, not stored.

### 4.9 Notifications

**`notifications`**: the in-app record, shared by web and mobile.

| Column          | Type         | Notes                                                 |
| --------------- | ------------ | ----------------------------------------------------- |
| `id`            | uuid         | PK                                                    |
| `user_id`       | uuid         | FK `users`                                            |
| `type`          | text         | Event key such as `booking.confirmed`                 |
| `title`, `body` | text         |                                                       |
| `data`          | jsonb        | `resource` (type and ID) for links, and `aboutUserId` |
| `dedupe_key`    | text?        | Unique with `user_id`                                 |
| `read_at`       | timestamptz? |                                                       |

- Index on `(user_id, created_at desc)`, and on `(user_id)` where `read_at is null`.

**`notification_deliveries`**: work queue for external channels, written in the same transaction as the notification. `id` PK, `notification_id` FK **cascade**, `channel` notification_channel, `status` delivery_status, `attempts` smallint default 0, `next_attempt_at` timestamptz?, `sent_at` timestamptz?, `provider_message_id` text?, `last_error` text?. Unique `(notification_id, channel)`. Index on `(next_attempt_at)` where status is `PENDING`.

**`automation_events`**: work queue for n8n, written in the same transaction as the event, and only while n8n is configured. `id` PK, `type` text, `data` jsonb with record IDs and times but no personal data, `status` delivery_status, `attempts` smallint default 0, `next_attempt_at` timestamptz, `sent_at` timestamptz?, `last_error` text?. Index on `(next_attempt_at)` where status is `PENDING`. Sent events are deleted after 30 days.

### 4.10 Audit

**`audit_logs`** (append-only)

| Column                         | Type            | Notes                                               |
| ------------------------------ | --------------- | --------------------------------------------------- |
| `id`                           | bigint identity | PK                                                  |
| `actor_id`                     | uuid?           | FK `users`. Null for system                         |
| `actor_roles`                  | app_role[]      | Roles at the time of the action                     |
| `action`                       | text            | For example `application.approve`                   |
| `resource_type`, `resource_id` | text            |                                                     |
| `is_sensitive`                 | boolean         | Sensitive entries are visible to `SUPER_ADMIN` only |
| `metadata`                     | jsonb           | Never contains secrets, tokens or document contents |
| `ip_address`                   | inet?           |                                                     |
| `request_id`                   | text?           |                                                     |

- Indexes: `(resource_type, resource_id, created_at)`, `(actor_id, created_at)`, `(created_at)`.

## 5. Status transitions

The backend enforces these. Every change writes an event row in the same transaction.

**Tutor applications**

| From                               | To                     | Actor                      |
| ---------------------------------- | ---------------------- | -------------------------- |
| `DRAFT`                            | `PENDING`              | Applicant                  |
| `PENDING`                          | `UNDER_REVIEW`         | Admin                      |
| `UNDER_REVIEW`                     | `APPROVED`, `REJECTED` | Admin, never the applicant |
| `DRAFT`, `PENDING`, `UNDER_REVIEW` | `WITHDRAWN`            | Applicant                  |

Approval is one transaction: update the application, create the tutor profile, grant `TUTOR`, then write the event, audit entry and notification. A rejected or withdrawn applicant can start a new application.

**Bookings** are confirmed automatically. The tutor does not approve them. The API creates them directly as `CONFIRMED`, so `DRAFT` and `EXPIRED` are not used yet. They are reserved for a future payment step.

| From        | To                     | Actor                                        |
| ----------- | ---------------------- | -------------------------------------------- |
| None        | `CONFIRMED`            | Student, if the slot is still free           |
| `CONFIRMED` | `CANCELLED_BY_STUDENT` | Student, at least 24 hours before the lesson |
| `CONFIRMED` | `CANCELLED_BY_TUTOR`   | Tutor, at least 24 hours before the lesson   |
| `CONFIRMED` | `CANCELLED_BY_ADMIN`   | Admin, at any time                           |
| `CONFIRMED` | `COMPLETED`            | Tutor or admin, after `ends_at`              |
| `CONFIRMED` | `NO_SHOW`              | Tutor or admin, after `starts_at`            |

All other statuses are final. The 24 hours come from `booking.cancellation_notice_minutes`. There are no cancellation charges until payments exist.

**Courses**: `DRAFT` → `PUBLISHED` → `ARCHIVED`, `DRAFT` → `ARCHIVED`, and `ARCHIVED` → `PUBLISHED`. Admin moderation is separate from the status.

**Enrolments**: `ACTIVE` ↔ `COMPLETED`, following the lessons that the student marks. The student can leave (`WITHDRAWN`) and return. The tutor or an administrator can remove access (`REVOKED`) and give it back.

## 6. Preventing double booking

1. A booking and its reservation are inserted in the same transaction.
2. The exclusion constraint rejects an overlapping reservation, even for simultaneous requests. The API returns `409 Conflict`.
3. The buffer is added after each lesson only. Adding it on both sides would double the gap.
4. Cancelling sets `released_at` in the same transaction, which frees the slot.
5. A deferred constraint trigger rejects any commit where a `PENDING_CONFIRMATION` or `CONFIRMED` booking lacks a live reservation for the same tutor covering the lesson.

The exclusion constraints need the `btree_gist` extension.

## 7. Ownership and access

| Data                                  | Owner                            | Others                                                             |
| ------------------------------------- | -------------------------------- | ------------------------------------------------------------------ |
| Account and profile                   | The user                         | Admins. Public sees a tutor's name, picture and location only      |
| Application and documents             | Applicant                        | Admins, through short-lived signed URLs                            |
| Application notes                     | Admins                           | Nobody else                                                        |
| Tutor profile, services, availability | Tutor                            | Admins. Public sees active profiles, services and calculated slots |
| Bookings                              | Student and tutor in the booking | Admins                                                             |
| Courses                               | Creator                          | Admins. Students see published content they may access             |
| Enrolment and progress                | Student                          | Course creator and admins, read-only                               |
| Notifications                         | Recipient                        | Nobody else                                                        |
| Audit logs                            | Platform                         | Admins see non-sensitive entries, superadmins see all              |

**Row Level Security** is enabled on every table with no policy for Supabase's `anon` and `authenticated` roles, and their table privileges are revoked. Clients therefore cannot bypass the backend. The backend connects as a dedicated `mschools_api` role with explicit policies. Migrations create it without a login; `pnpm db:api-login` sets its password per environment. It does not own the tables and cannot change the schema. Migrations use a separate credential.

`audit_logs`, `booking_events` and `tutor_application_events` give `mschools_api` only `SELECT` and `INSERT`.

## 8. Data lifecycle

- **Accounts** are never hard-deleted. Deletion sets `DEACTIVATED`, removes the Auth identity, and clears email, contact details, picture and biography. It is refused while a lesson is upcoming or an admin role is held. The name becomes a placeholder. Bookings and audit entries keep pointing to the anonymised row. Courses of the account are archived, so enrolled students keep their access, and its own enrolments end.
- **Application personal data and documents** are erased with the account. Documents of rejected applicants are otherwise kept indefinitely, with no automatic deletion.
- **Services, modules and lessons** are archived so bookings and progress stay valid.
- **Bookings, events and audit logs** are kept permanently.
- **Notifications** are deleted with the account, including those of other people that mention its name. Emails that were sent cannot be erased, so they never contain reasons or notes. Notifications can be purged after a retention period without affecting other data.

## 9. Future payments and video

No tables are proposed for these. The integration points are:

- Payments, commissions, payouts and refunds will reference `bookings.id` or `course_enrollments.id` and use the booking's price snapshot.
- Video sessions and attendance will reference `bookings.id`.
- Payment state will have its own tables. It will not be added to `booking_status`.

The backend holds the parameters of a future video service in `apps/backend/src/modules/video/video-provider.ts`. It is a contract only: nothing implements or calls it, and no page shows a meeting link. To add a service later:

1. Write a `VideoProvider` for the chosen service, with its keys in the environment.
2. Add a migration with `video_sessions` (one for each booking, with the provider's name and session ID) and `video_attendance`.
3. Create the session after a booking is confirmed, and close it after a cancellation. Do both outside the booking transaction, so an outage of the service never blocks a booking.
4. Add an endpoint under `/bookings/:id` that gives the student and the tutor a personal, short-lived link.

## 10. Migration strategy

1. Define tables in `database/schema`, one file per section 4 area. Generate SQL with `drizzle-kit generate` and commit it under `database/migrations`.
2. Write custom migrations for what Drizzle does not generate: extensions, exclusion constraints, triggers, database roles and grants.
3. Review the SQL of every migration. Never edit one that has been applied to a shared environment; add another.
4. Never use `drizzle-kit push` or manual changes on staging or production.
5. Apply in order: local, staging, production. Use `DATABASE_DIRECT_URL` for migrations and `DATABASE_URL` at runtime. Take a backup before production.
6. Make breaking changes in steps: add the new structure, backfill, switch the code, then remove the old structure in a later release.
7. Test migrations by applying all of them to an empty database that runs the same PostgreSQL major version as Supabase.

**Migrations**

| File                          | Content                                                                                                             |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| `0000_extensions`             | `btree_gist` in the `extensions` schema                                                                             |
| `0001_initial_schema`         | Generated: enums, tables, keys, checks, indexes, Row Level Security                                                 |
| `0002_constraints_and_access` | Custom: exclusion constraints, deferrable positions, reservation triggers, `mschools_api` role, grants and policies |
| `0003_automation_events`      | Generated, with a custom grant and policy: the queue for n8n                                                        |

A new table needs its own grant and policy for `mschools_api` in the same migration. A test fails if a table has no policy.

**Seeds** come in two kinds. Reference seeds (languages, categories, permissions, settings) can be rerun safely and run everywhere. Development seeds contain sample users and never run in production. The first `SUPER_ADMIN` is granted by a one-off audited script, never by a seed or public registration.

**Database tests** run with `pnpm db:test`. They create a temporary database on the local server, apply every migration, and drop it afterwards.

## 11. Business decisions

| Question                                     | Decision                                                             |
| -------------------------------------------- | -------------------------------------------------------------------- |
| Tutor confirmation                           | None. Bookings are confirmed automatically                           |
| Launch currency                              | USD                                                                  |
| Free lessons                                 | Only trials of up to 30 minutes                                      |
| Trials per student                           | One with each tutor. Cancelled trials do not count                   |
| Courses                                      | Free for every signed-in user until payments exist                   |
| Place of the lesson                          | Not shown yet. Only the parameters for a future video service exist  |
| Lesson start times                           | Full and half hours of the tutor's clock                             |
| Minimum age of tutors                        | 18                                                                   |
| Date of birth on applications                | Mandatory on submission                                              |
| Documents of rejected applicants             | Kept indefinitely, unless the account is deleted                     |
| Account deletion                             | Erases application data and documents                                |
| Student booking two lessons at the same time | Rejected by the API                                                  |
| Lesson reminder                              | About 24 hours before, for lessons booked at least 25 hours ahead    |
| Emails that can be switched off              | Lessons, courses and announcements                                   |
| AI assistance                                | Optional. Answers are not stored, and people make every decision     |
| Cancellation                                 | At least 24 hours before the lesson. No charges until payments exist |
