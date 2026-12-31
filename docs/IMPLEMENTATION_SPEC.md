# mschools
## Complete Software Architecture & Implementation Specification

**Document purpose:** Master technical specification and development instructions for Claude Code.

**Project status:** Initial development.

**Development environment:** Existing `mschools` folder, already created and opened in Visual Studio Code.

---

# 1. Project overview

## 1.1 Project vision

mschools is a multi-platform tutoring marketplace and online learning platform connecting students with qualified tutors.

Users should be able to discover tutors, explore tutoring services, book lessons, enroll in courses and manage their learning activities.

Individuals interested in teaching can apply to become tutors by submitting their personal information, CV, qualifications and supporting documents.

Applications must be reviewed and approved by platform administrators before applicants receive tutor privileges.

Approved tutors can create their profiles, publish services, configure pricing and manage their availability.

The platform will eventually support integrated payments, tutor payouts, refunds and in-app video conferencing. These features are deliberately excluded from the initial implementation.

## 1.2 Core platform capabilities

The initial platform must support:

1. User registration and authentication.
2. User profiles and account management.
3. Tutor applications and document submissions.
4. Admin application review and approval.
5. Separate administrator and superadministrator roles.
6. Tutor profiles and public listings.
7. Tutoring services and pricing.
8. Platform commission/markup calculation.
9. Tutor availability and scheduling.
10. Student booking management.
11. Course creation and management.
12. Student course enrollment.
13. Learning resources and progress tracking.
14. Notifications and email automation.
15. Administrative dashboards.
16. Platform configuration and audit logging.
17. AI-assisted features where appropriate.

## 1.3 Non-negotiable architectural principles

The entire project must follow these principles.

**Principle 1 — Database first**

The database architecture must be designed and established before frontend feature development.

**Principle 2 — One centralized backend**

There must be one uniform backend serving the web application and all future native mobile applications.

**Principle 3 — Four distinct account roles**

The platform must have four roles:

- USER
- TUTOR
- ADMIN
- SUPER_ADMIN

**Principle 4 — Platform independence**

Business logic must live in the centralized backend, not inside the web frontend. Future mobile applications must not require a separate implementation of platform business rules.

**Principle 5 — Incremental implementation**

Development must follow the documented phases. Claude Code must not independently jump ahead to later phases.

---

# 2. Project identity and existing development environment

## 2.1 Official project name

The official project name is:

**mschools**

Use this name consistently throughout the project, documentation, repository configuration and application metadata.

## 2.2 Existing project directory

The project directory has already been created and is currently open in Visual Studio Code.

```text
mschools/
```

This directory is the project root.

Claude Code must work directly inside this existing directory.

It must not:
- Create another parent project directory.
- Create a nested `mschools/mschools` directory.
- Move the project to another location.
- Delete existing files without inspecting them.
- Overwrite existing configurations without understanding their purpose.

Before making changes, inspect the current directory structure and preserve useful existing work.

---

# 3. System architecture

## 3.1 Architecture overview

mschools must use a modular monorepo architecture.

The system will consist of:

- A web frontend.
- A centralized backend API.
- A shared PostgreSQL database.
- Shared packages for types, validation and API communication.
- A future native mobile application.

The web frontend and mobile applications must communicate with the same backend.

```text
                   mschools Platform
                          |
             ---------------------------
             |                         |
        Web Application          Mobile Applications
           Next.js               React Native / Expo
             |                         |
             -----------|--------------
                        |
                Central Backend
                  Fastify API
                        |
              -------------------
              |        |        |
           Auth     Services   Business
                    and API      Logic
              -------------------
                        |
                 Drizzle ORM
                        |
                 PostgreSQL
                   Supabase
                        |
              -------------------
              |                 |
          File Storage     Background Jobs
          Supabase         n8n / Services
```

## 3.2 Centralized backend requirement

The backend must be independent of the frontend.

The backend will manage:

- Authentication verification.
- Authorization and permissions.
- User management.
- Tutor applications.
- Tutor profiles.
- Services.
- Pricing calculations.
- Availability.
- Booking operations.
- Course management.
- Enrollments.
- Notifications.
- Administrative operations.
- Audit logging.
- Future payment and video integrations.

The Next.js frontend must consume the backend API.

It must not directly implement independent business logic against the database.

Future Android and iOS applications must consume the same API endpoints.

## 3.3 Modular monolith

Begin with a modular monolith rather than microservices.

Organize backend functionality into independent modules with clear responsibilities and interfaces.

This keeps initial development and deployment manageable while allowing individual modules to be separated into services in the future if necessary.

---

# 4. Technology stack

The following is the mandatory initial technology stack.

## 4.1 Web frontend

| Technology | Purpose |
|---|---|
| Next.js | Web application framework |
| React | UI development |
| TypeScript | Type safety |
| Tailwind CSS | Styling |
| shadcn/ui | UI component system |
| React Hook Form | Form management |
| Zod | Input validation |
| TanStack Query | API state and data fetching |

## 4.2 Central backend

| Technology | Purpose |
|---|---|
| Node.js LTS | Runtime |
| Fastify | Backend framework |
| TypeScript | Type safety |
| REST API | Client-server communication |
| Drizzle ORM | Database access |
| Zod | Validation |
| Supabase Auth | Authentication service |
| JWT verification | Backend authentication verification |

## 4.3 Database and storage

| Technology | Purpose |
|---|---|
| Supabase PostgreSQL | Primary database |
| Supabase Auth | Identity and authentication |
| Supabase Storage | Documents, images and files |
| Drizzle Kit | Database migrations |
| PostgreSQL constraints | Data integrity |
| PostgreSQL indexes | Query performance |
| Row Level Security | Additional database access protection |

## 4.4 Future mobile development

| Technology | Purpose |
|---|---|
| React Native | Native mobile development |
| Expo | Mobile development and builds |
| TypeScript | Shared language |
| Shared API client | Backend communication |
| Shared validation packages | Consistent validation contracts |

Mobile applications are not part of the initial implementation, but the architecture must support them without restructuring the backend.

## 4.5 Supporting services

| Technology | Purpose |
|---|---|
| pnpm | Package management |
| Turborepo | Monorepo orchestration |
| GitHub | Version control |
| Resend | Transactional emails |
| n8n | Workflow automation |
| Sentry | Error monitoring |
| Vitest | Unit and integration testing |
| Playwright | Web end-to-end testing |
| Postman or Bruno | API testing |

Additional services may be introduced only when justified and documented.

---

# 5. Repository structure

Use a pnpm and Turborepo monorepo.

The following is the intended structure relative to the existing project root:

```text
mschools/
│
├── apps/
│   ├── web/
│   │   ├── src/
│   │   ├── public/
│   │   └── package.json
│   │
│   ├── backend/
│   │   ├── src/
│   │   │   ├── modules/
│   │   │   ├── middleware/
│   │   │   ├── plugins/
│   │   │   ├── services/
│   │   │   ├── utils/
│   │   │   └── server.ts
│   │   └── package.json
│   │
│   └── mobile/
│       └── README.md
│
├── packages/
│   ├── api-client/
│   ├── validation/
│   ├── types/
│   ├── constants/
│   └── config/
│
├── database/
│   ├── schema/
│   ├── migrations/
│   └── seeds/
│
├── docs/
│   ├── IMPLEMENTATION_SPEC.md
│   ├── DATABASE_SCHEMA.md
│   ├── API_DOCUMENTATION.md
│   ├── PERMISSIONS.md
│   └── DEVELOPMENT_ROADMAP.md
│
├── tests/
│
├── .env.example
├── .gitignore
├── package.json
├── pnpm-workspace.yaml
├── turbo.json
└── README.md
```

This is the target structure. Inspect the existing directory before creating anything.

The mobile directory can remain a placeholder until mobile development begins.

---

# 6. Database-first development

This is one of the most important requirements of the project.

## 6.1 Database-first methodology

Do not begin by building frontend pages and subsequently inventing database tables to support them.

The correct development order is:

1. Identify the complete platform entities.
2. Design the relational database.
3. Establish relationships and cardinality.
4. Define primary and foreign keys.
5. Define unique constraints and indexes.
6. Define status enums and state transitions.
7. Define authorization and data ownership rules.
8. Configure Drizzle ORM.
9. Create version-controlled migrations.
10. Apply and test the migrations.
11. Document the database schema.
12. Implement backend modules and API contracts.
13. Implement frontend features against those APIs.

## 6.2 Database architecture requirements

The database must be designed to support the entire planned platform, even where certain functionality will be implemented later.

Consider future requirements when defining:

- User relationships.
- Tutor applications.
- Tutor qualifications.
- Services and pricing.
- Scheduling.
- Bookings.
- Courses.
- Enrollment.
- Notifications.
- Payment records.
- Tutor payouts.
- Refunds.
- Video sessions.
- Attendance.
- Administrative auditing.

Payment and video functionality must not be implemented in the initial release. Their future integration points should nevertheless be considered in the data architecture.

## 6.3 Database integrity

Use database-level constraints wherever possible.

Examples:

- Unique email or identity references.
- Unique tutor application identifiers.
- Foreign keys.
- Non-negative prices.
- Valid booking time ranges.
- Unique enrollment relationships.
- Prevention of conflicting bookings.
- Valid status transitions enforced through backend operations.

Do not rely exclusively on frontend validation.

## 6.4 Migrations

Every database modification must be represented by a version-controlled migration.

Use Drizzle Kit for migration generation and execution.

Never make undocumented manual changes to the production database.

Maintain development, staging and production environments separately.

## 6.5 Database documentation

Create:

`docs/DATABASE_SCHEMA.md`

It must contain:

- All tables.
- Column names and data types.
- Primary keys.
- Foreign keys.
- Relationships.
- Constraints.
- Indexes.
- Enums.
- Ownership rules.
- Data lifecycle descriptions.
- Migration instructions.

---

# 7. User accounts and role management

## 7.1 Account roles

The platform must support exactly four primary roles.

### USER

Regular platform users can:

- Register and log in.
- Manage their profiles.
- Browse tutors.
- Browse tutoring services.
- Book lessons.
- Manage their bookings.
- Browse courses.
- Enroll in available courses.
- Track learning progress.
- Submit tutor applications.

### TUTOR

Approved tutors can:

- Manage their tutor profiles.
- Add qualifications.
- Add teaching languages.
- Add specializations.
- Create tutoring services.
- Set base prices.
- Configure lesson durations.
- Configure availability.
- Manage incoming booking requests.
- Manage courses where authorized.
- View their teaching activity.

Tutor privileges must only be granted after administrative approval.

### ADMIN

Administrators can:

- Review tutor applications.
- Approve and reject tutor applications.
- Request additional information.
- Manage ordinary users.
- Manage approved tutors.
- Moderate profiles and course content.
- Oversee bookings.
- Handle operational issues.
- View relevant platform activity.
- Access administrative reporting.
- Perform authorized administrative configuration.

### SUPER_ADMIN

Superadministrators have the highest level of platform control.

They can:

- Perform all authorized admin operations.
- Create, suspend and manage admin accounts.
- Manage administrative role assignments.
- Configure global platform settings.
- Manage system-wide permissions.
- Access sensitive audit logs.
- Manage critical system configuration.
- Oversee platform-wide operations.

Superadmin privileges must never be assigned through ordinary public registration.

## 7.2 Permission matrix

| Operation | USER | TUTOR | ADMIN | SUPER_ADMIN |
|---|---|---|---|---|
| Manage own profile | Yes | Yes | Yes | Yes |
| Browse tutors | Yes | Yes | Yes | Yes |
| Book services | Yes | Yes | Yes | Yes |
| Apply as tutor | Yes | No | No | No |
| Manage tutor services | No | Own | Yes | Yes |
| Manage tutor availability | No | Own | Yes | Yes |
| Manage bookings | Own | Own | Yes | Yes |
| Review applications | No | No | Yes | Yes |
| Approve applications | No | No | Yes | Yes |
| Manage users | No | No | Yes | Yes |
| Manage admin accounts | No | No | No | Yes |
| Configure platform | No | No | Limited | Yes |
| Manage superadmins | No | No | No | Yes |

The final permissions must be documented in `docs/PERMISSIONS.md`.

## 7.3 Authorization implementation

All permissions must be checked on the backend.

The frontend can hide unavailable features, but hiding a button or page must never be considered authorization.

Implement:

- Authentication middleware.
- Role-based authorization middleware.
- Resource ownership checks.
- Administrative permission checks.
- Superadmin-only checks.
- Audit logging for sensitive actions.

Avoid relying exclusively on a single role field if future permissions need more granular control. The role model must remain extensible.

---

# 8. User registration and profiles

Users must be able to register through the public application.

Initial registration fields:

- Full name.
- Email.
- Password or supported authentication method.
- Country.
- Preferred language.
- Time zone.

Additional profile information can be collected after registration.

Profile functionality:

- View profile.
- Edit personal details.
- Upload profile picture.
- Change password through the authentication system.
- Manage account preferences.
- View account status.

Users must have one account that can be used throughout the platform.

A user applying to become a tutor must not need to register a separate tutor account.

---

# 9. Tutor application system

## 9.1 Application workflow

Any eligible USER can apply to become a tutor.

The application should be divided into logical steps.

### Step 1 — Personal information

- Full name.
- Date of birth, if required.
- Country.
- City.
- Contact information.
- Profile photograph.

### Step 2 — Teaching information

- Languages taught.
- Languages spoken.
- Dialects.
- Teaching specializations.
- Teaching experience.
- Preferred student groups.
- Teaching methodology.

### Step 3 — Education and qualifications

- Education history.
- Degrees.
- Certifications.
- Professional qualifications.
- Institutions.
- Graduation dates.

### Step 4 — Documents

- CV/resume.
- Qualification certificates.
- Supporting documents.
- Other relevant credentials.

### Step 5 — Preferences

- Preferred teaching format.
- Preferred lesson durations.
- Availability preferences.
- Introductory biography.

Users should be able to save an unfinished application as a draft.

## 9.2 Application statuses

```text
DRAFT
PENDING
UNDER_REVIEW
APPROVED
REJECTED
WITHDRAWN
```

## 9.3 Administrative review

Admins and superadmins must be able to:

- View submitted applications.
- Review application information.
- Access supporting documents securely.
- Add internal notes.
- Request further information.
- Approve applications.
- Reject applications with an explanation.
- View application history.

## 9.4 Approval rules

Only an authorized administrator can approve a tutor application.

AI tools may assist with CV summaries or document organization, but must not independently approve or reject applicants.

Upon approval:

1. Update the application status.
2. Activate the corresponding tutor profile.
3. Grant the appropriate tutor permissions.
4. Record the administrative action.
5. Notify the applicant.

Upon rejection, notify the applicant with the appropriate explanation.

---

# 10. Tutor profiles and services

## 10.1 Tutor profiles

Approved tutors must be able to manage public profiles containing:

- Name.
- Profile picture.
- Biography.
- Country and location.
- Languages taught.
- Languages spoken.
- Dialects.
- Teaching experience.
- Education.
- Qualifications.
- Specializations.
- Teaching methodology.
- Publicly visible services.

Do not expose private application documents through public profiles.

## 10.2 Tutoring services

Tutors can create multiple services.

Examples include:

- Individual lessons.
- Conversation practice.
- Language courses.
- Grammar lessons.
- Exam preparation.
- Pronunciation training.
- Specialized instruction.

Each service should support:

- Title.
- Description.
- Category.
- Tutor.
- Lesson duration options.
- Base price.
- Currency.
- Active/inactive status.
- Optional introductory information.

## 10.3 Platform pricing and markup

The platform will add a 15% markup to the tutor's base price.

Formula:

```text
Student Price = Tutor Base Price × 1.15
```

Example:

```text
Tutor Base Price: $20
Platform Markup: 15%
Student Price: $23
```

The tutor receives the base price as the intended pre-payout amount, subject to future payment, refund and settlement rules.

Important implementation requirements:

- Calculate the markup on the backend.
- Never trust a frontend-supplied student price.
- Store monetary values as integer minor units.
- Store currency explicitly.
- Avoid floating-point monetary calculations.
- Store price snapshots when a booking is created.
- Ensure existing bookings are not altered when tutors update their prices.

The markup should be configurable by authorized administrators in a future platform settings interface. The initial default is 15%.

---

# 11. Scheduling and availability

## 11.1 Tutor availability

Tutors must be able to configure their availability through a calendar interface.

Support:

- Weekly recurring availability.
- Individual availability periods.
- Breaks.
- Days off.
- Holidays.
- One-time exceptions.
- Lesson durations.
- Buffer time.
- Minimum advance booking notice.
- Maximum advance booking period.
- Time zone.

## 11.2 Time zones

Scheduling must properly support users and tutors located in different countries.

Use IANA time zone identifiers.

Examples:

```text
Asia/Karachi
Europe/London
America/New_York
Asia/Dubai
```

Store actual timestamps in UTC.

Convert them to the appropriate local time for display.

Handle daylight-saving transitions correctly.

## 11.3 Slot generation

The backend must calculate bookable slots based on:

- Tutor availability.
- Existing bookings.
- Lesson duration.
- Buffer time.
- Exceptions.
- Minimum notice.
- Maximum booking window.
- Time zone.

The frontend must display the slots returned by the backend.

## 11.4 Double-booking prevention

Prevent concurrent bookings of the same tutor and overlapping time periods.

This must be protected at database level.

Use suitable PostgreSQL constraints or transaction-based reservation logic.

Frontend availability checks alone are insufficient.

## 11.5 Calendar integration

Google Calendar integration may be added as an optional feature.

It should use OAuth and a centralized backend integration.

Do not make external calendar access mandatory for basic scheduling.

---

# 12. Booking management

## 12.1 Student booking workflow

The booking process should be:

1. Student discovers a tutor.
2. Student opens the tutor profile.
3. Student selects a tutoring service.
4. Student selects lesson duration.
5. Student views available slots.
6. Student selects a suitable time.
7. Student submits a booking request.
8. The backend validates availability.
9. The booking is created.
10. Relevant parties are notified.

## 12.2 Booking statuses

```text
DRAFT
PENDING_CONFIRMATION
CONFIRMED
CANCELLED_BY_STUDENT
CANCELLED_BY_TUTOR
COMPLETED
NO_SHOW
EXPIRED
```

The exact transitions between these statuses must be documented and enforced by the backend.

## 12.3 Tutor booking management

Tutors can:

- View incoming bookings.
- View booking details.
- Accept or reject requests where the workflow permits.
- Cancel bookings under platform rules.
- View upcoming sessions.
- Mark sessions completed.
- Report no-shows where authorized.

## 12.4 Student booking management

Students can:

- View upcoming bookings.
- View booking history.
- View booking details.
- Cancel bookings where permitted.
- View status changes.

## 12.5 Admin booking management

Admins and superadmins can:

- View platform-wide bookings.
- Search and filter bookings.
- Inspect booking histories.
- Assist with disputes.
- Cancel bookings where authorized.
- Review operational activity.

## 12.6 Initial release restrictions

The initial implementation must not include:

- Payment collection.
- Tutor payouts.
- Refund processing.
- Payment confirmation.
- Integrated video conferencing.

Do not create fake payment records or display unpaid bookings as paid.

Bookings in the initial system are scheduling records, not proof of financial settlement.

---

# 13. Courses and learning management

The platform must support structured educational courses.

## 13.1 Course creation

Authorized tutors can create and manage courses.

Course information:

- Title.
- Description.
- Cover image.
- Category.
- Tutor or creator.
- Learning objectives.
- Course level.
- Language.
- Publication status.

## 13.2 Course structure

Courses should support:

```text
Course
  |
  |-- Module 1
  |     |-- Lesson 1
  |     |-- Lesson 2
  |
  |-- Module 2
        |-- Lesson 1
        |-- Lesson 2
```

## 13.3 Lesson content

Lessons may contain:

- Text.
- Images.
- External video links.
- Downloadable documents.
- Worksheets.
- Audio files.
- External learning resources.

## 13.4 Course statuses

```text
DRAFT
PUBLISHED
ARCHIVED
```

## 13.5 Student enrollment

The initial platform must support enrollment records and access control.

Students should be able to:

- View enrolled courses.
- Access permitted lessons.
- Download permitted resources.
- Mark lessons as completed.
- Track course progress.

Payment-dependent purchasing and paid enrollment must be integrated later.

Do not simulate successful purchases in the initial implementation.

---

# 14. Notifications and communications

Implement a centralized notification module.

## 14.1 Notification channels

Initial channels:

- In-app notifications.
- Email notifications.

Future channels may include:

- Push notifications.
- SMS.
- WhatsApp integrations.

## 14.2 Notification events

Support notifications for:

- Successful registration.
- Account changes.
- New tutor application.
- Application review.
- Application approval.
- Application rejection.
- Additional information requests.
- New booking requests.
- Booking confirmations.
- Booking cancellations.
- Course enrollment.
- Course updates.
- Administrative announcements.

## 14.3 Notification architecture

Notifications should originate from backend events.

Use Resend for transactional emails.

Use n8n for appropriate external workflows and automation.

Keep notification records in the central database so the web and future mobile applications can access the same notification history.

---

# 15. AI-assisted features

AI can be introduced as an optional assistance layer.

Potential capabilities:

1. CV summarization.
2. Tutor profile writing assistance.
3. Tutor recommendations.
4. Student support assistant.
5. Course description assistance.
6. Educational content assistance.
7. Automated categorization of applications.

AI functionality must be implemented through backend services.

## 15.1 AI safety and permissions

AI must not:

- Independently approve tutor applications.
- Independently grant administrative privileges.
- Change financial records.
- Execute unrestricted database operations.
- Access private documents without authorization.
- Override human administrative decisions.

Human administrators retain authority over application decisions and sensitive platform operations.

AI integrations should be optional and should not prevent normal platform functionality if an AI provider is unavailable.

---

# 16. Database entities and initial schema requirements

The following entities must be considered during the initial database design.

The exact columns, constraints and relationships must be documented in `docs/DATABASE_SCHEMA.md`.

## 16.1 User and authentication entities

- `users`
- `user_roles`
- `user_profiles`

Supabase Auth should manage identity credentials. The application database should maintain corresponding user records and application-specific profile information.

## 16.2 Tutor application entities

- `tutor_applications`
- `tutor_documents`
- `tutor_application_notes`

## 16.3 Tutor profile entities

- `tutor_profiles`
- `tutor_languages`
- `tutor_qualifications`
- `tutor_specializations`
- `tutor_services`
- `service_durations`

## 16.4 Platform configuration entities

- `platform_settings`

## 16.5 Scheduling entities

- `tutor_availability`
- `availability_exceptions`
- `calendar_connections`
- `calendar_sync_logs`

## 16.6 Booking entities

- `bookings`
- `booking_events`
- `booking_reservations`

## 16.7 Course entities

- `courses`
- `course_modules`
- `course_lessons`
- `course_enrollments`
- `lesson_progress`
- `course_resources`

## 16.8 Notification entities

- `notifications`
- `notification_deliveries`

## 16.9 Security and administration entities

- `audit_logs`

## 16.10 Future integration entities

Consider future entities for:

- Payments.
- Payment transactions.
- Tutor payouts.
- Refunds.
- Platform commissions.
- Video sessions.
- Session attendance.

These entities must be introduced when the relevant business rules are properly designed. Do not create speculative financial workflows or fake payment records merely to fill the schema.

---

# 17. Backend API architecture

## 17.1 API requirements

All client applications must use a versioned REST API.

Initial API prefix:

```text
/api/v1
```

The API must:

- Be independent of the frontend.
- Use consistent response formats.
- Validate incoming requests.
- Enforce authorization.
- Return appropriate HTTP status codes.
- Provide structured errors.
- Support pagination.
- Support filtering and sorting where appropriate.
- Be documented.
- Be tested independently of the frontend.

## 17.2 API modules

Suggested endpoint groups:

```text
/api/v1/auth
/api/v1/users
/api/v1/profiles
/api/v1/applications
/api/v1/tutors
/api/v1/services
/api/v1/availability
/api/v1/bookings
/api/v1/courses
/api/v1/enrollments
/api/v1/notifications
/api/v1/admin
/api/v1/superadmin
```

Exact endpoint definitions must be documented in:

`docs/API_DOCUMENTATION.md`

## 17.3 Shared API client

Create a reusable typed API client package.

The web application must use this package.

Future React Native applications must use the same package where compatible.

The API client should handle:

- Authentication tokens.
- Request headers.
- Response parsing.
- Error handling.
- Request timeouts.
- Refresh or reauthentication flows where supported.

Avoid coupling the API client to browser-only functionality.

---

# 18. Frontend application structure

## 18.1 Public website

Public routes should include:

- Landing page.
- Tutor discovery.
- Tutor profiles.
- Service listings.
- Course catalog.
- Login.
- Registration.
- Tutor application information.

## 18.2 Student dashboard

Student dashboard features:

- Overview.
- Profile.
- Upcoming bookings.
- Booking history.
- Course enrollments.
- Learning progress.
- Notifications.
- Settings.

## 18.3 Tutor dashboard

Tutor dashboard features:

- Overview.
- Tutor profile.
- Services.
- Pricing.
- Availability calendar.
- Booking management.
- Course management.
- Notifications.
- Settings.

## 18.4 Admin dashboard

Admin dashboard features:

- Overview.
- User management.
- Tutor applications.
- Application review.
- Tutor management.
- Booking management.
- Course moderation.
- Platform activity.
- Reports.
- Audit history where authorized.

## 18.5 Superadmin dashboard

Superadmin dashboard features:

- Platform overview.
- Admin account management.
- Role and permission management.
- Global platform settings.
- System configuration.
- Administrative oversight.
- Sensitive audit logs.
- Platform-wide operational controls.

The admin and superadmin dashboards may share UI components but must enforce different backend permissions.

---

# 19. Security and data protection

Security must be considered throughout development rather than added at the end.

## 19.1 Authentication

- Use Supabase Auth.
- Verify authentication tokens on the backend.
- Never trust client-provided user IDs.
- Enforce account status checks.
- Protect authentication and recovery flows.

## 19.2 Authorization

- Enforce permissions on every protected backend operation.
- Check resource ownership.
- Protect tutor application decisions.
- Prevent role escalation.
- Restrict superadmin operations.
- Audit sensitive administrative actions.

## 19.3 File security

Tutor CVs and supporting documents must be stored in private storage.

Requirements:

- Private storage buckets.
- Signed URLs for authorized access.
- File type validation.
- File size limits.
- Appropriate access controls.
- No public CV URLs.
- No unrestricted access to uploaded documents.

## 19.4 Database security

- Apply appropriate Row Level Security policies.
- Restrict privileged database credentials.
- Protect service role keys.
- Use server-side access for privileged operations.
- Validate all input.
- Use parameterized database queries through the ORM.
- Apply database constraints.

## 19.5 Administrative security

- Superadmin privileges must be tightly restricted.
- Ordinary users must never be able to assign themselves elevated roles.
- Admin account management must be superadmin-controlled.
- Sensitive actions must be recorded.
- Never expose privileged secrets to frontend applications.

## 19.6 Audit logging

Record important operations, including:

- Application approvals.
- Application rejections.
- Role changes.
- Account suspension.
- Administrative configuration changes.
- Booking interventions.
- Sensitive document access where appropriate.

Audit records should contain the actor, action, affected resource, timestamp and relevant metadata.

Do not store passwords, access tokens or other secrets in audit logs.

---

# 20. Testing and quality assurance

## 20.1 Testing tools

Use:

- Vitest for unit tests.
- Integration tests for backend modules.
- Playwright for web end-to-end testing.
- API testing through Postman or Bruno.

## 20.2 Mandatory test scenarios

Test:

1. User registration.
2. Login and authentication.
3. User profile management.
4. Role assignment.
5. Unauthorized access prevention.
6. Tutor application submission.
7. Private document access.
8. Admin application review.
9. Application approval and rejection.
10. Superadmin-only operations.
11. Tutor profile management.
12. Service creation.
13. Correct 15% markup calculation.
14. Availability generation.
15. Time zone handling.
16. Double-booking prevention.
17. Booking cancellation.
18. Course creation.
19. Course enrollment.
20. Learning progress tracking.
21. Notification delivery.

Backend permission tests must be independent of frontend visibility.

---

# 21. Development phases and implementation order

Claude Code must follow the phases in order.

A phase must be completed, tested and reviewed before proceeding to the next phase.

## Phase 0 — Repository inspection and project foundation

Objectives:

- Inspect the existing `mschools` directory.
- Identify existing files and configurations.
- Preserve useful existing work.
- Initialize pnpm if required.
- Configure Turborepo.
- Configure TypeScript.
- Establish the monorepo.
- Initialize the Next.js web application.
- Initialize the Fastify backend.
- Configure environment variables.
- Configure Git and `.gitignore`.
- Create project documentation structure.

Deliverables:

- Working repository structure.
- Working development commands.
- Basic web application startup.
- Basic backend startup.
- `.env.example`.
- Updated README.

Do not build application features yet.

## Phase 1 — Complete database architecture

This phase must be completed before frontend feature development.

Objectives:

- Design all initial database entities.
- Establish relationships.
- Define constraints.
- Define indexes.
- Define enums.
- Define role architecture.
- Define data ownership.
- Configure Drizzle ORM.
- Create initial migrations.
- Configure database connection.
- Create seed scripts.
- Test migrations.

Deliverables:

- `DATABASE_SCHEMA.md`.
- Initial database migrations.
- Drizzle configuration.
- Seed scripts.
- Database documentation.

## Phase 2 — Backend foundation and authentication

Objectives:

- Initialize Fastify modules.
- Configure database access.
- Configure Supabase Auth verification.
- Implement authentication middleware.
- Implement role-based authorization.
- Implement centralized error handling.
- Implement request validation.
- Implement API versioning.
- Implement API documentation.

Deliverables:

- Functional backend foundation.
- Authentication endpoints or integration.
- Authorization middleware.
- Initial backend tests.

## Phase 3 — User management and profiles

Objectives:

- User registration and login integration.
- Profile creation.
- Profile editing.
- Account management.
- Role management.
- User dashboard API.

Deliverables:

- Functional user management.
- User-facing web interfaces.
- Permission tests.

## Phase 4 — Tutor applications and administration

Objectives:

- Multi-step application form.
- Draft applications.
- Document uploads.
- Application submission.
- Admin review interface.
- Approval and rejection.
- Application history.
- Admin and superadmin dashboards.

Deliverables:

- Complete tutor application workflow.
- Secure document storage.
- Administrative approval system.
- Audit logging.

## Phase 5 — Tutor profiles and services

Objectives:

- Tutor profile creation.
- Tutor profile editing.
- Qualification management.
- Language and specialization management.
- Service creation.
- Lesson duration configuration.
- Base pricing.
- 15% markup calculation.

Deliverables:

- Public tutor profiles.
- Service management.
- Correct pricing display.

## Phase 6 — Scheduling and booking

Objectives:

- Weekly availability.
- Availability exceptions.
- Slot generation.
- Time zone handling.
- Booking creation.
- Booking confirmation workflow.
- Cancellation.
- Double-booking prevention.
- Tutor and student booking dashboards.

Deliverables:

- Functional scheduling system.
- Functional booking system.
- Booking tests.

## Phase 7 — Courses and learning management

Objectives:

- Course creation.
- Course editing.
- Module management.
- Lesson management.
- Resource uploads.
- Enrollment records.
- Progress tracking.

Deliverables:

- Course management interfaces.
- Student learning dashboard.
- Enrollment and progress functionality.

## Phase 8 — Notifications and automation

Objectives:

- In-app notifications.
- Transactional email.
- Resend integration.
- n8n workflows.
- Notification event processing.

Deliverables:

- Functional notification system.
- Documented automation workflows.

## Phase 9 — AI-assisted functionality

Objectives:

- CV summaries.
- Profile assistance.
- Tutor recommendations.
- Student support assistant.

Deliverables:

- Optional AI service integrations.
- Permission restrictions.
- AI error handling.

## Phase 10 — Production readiness

Objectives:

- Security review.
- Performance review.
- Database backup strategy.
- Error monitoring.
- Logging.
- Deployment configuration.
- End-to-end testing.
- Environment validation.
- Documentation review.

Deliverables:

- Production-ready web application.
- Production-ready backend.
- Deployment documentation.
- Operational checklist.

---

# 22. Deployment and environment management

Use separate environments.

Recommended:

- Local development.
- Staging.
- Production.

Potential hosting:

| Component | Suggested platform |
|---|---|
| Web application | Vercel |
| Backend API | Railway |
| PostgreSQL | Supabase |
| File storage | Supabase Storage |
| Automation | n8n hosting |
| Source code | GitHub |

The final hosting choices can be adjusted based on cost, availability and operational requirements.

## 22.1 Environment variables

Create `.env.example` with placeholders for:

```text
NODE_ENV=
APP_URL=
API_URL=

SUPABASE_URL=
SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=

DATABASE_URL=
DATABASE_DIRECT_URL=

RESEND_API_KEY=

N8N_WEBHOOK_URL=

SENTRY_DSN=

AI_PROVIDER_API_KEY=
```

Add any additional variables required by the selected libraries.

Never commit real secrets to GitHub.

Use separate credentials for development, staging and production.

---

# 23. Future payment and video conferencing modules

Payment processing and integrated video conferencing are intentionally excluded from the initial release.

However, the centralized backend must be designed so these modules can be added without rebuilding the application.

## 23.1 Future payment module

Potential functionality:

- Student payments.
- Payment provider integrations.
- Transaction records.
- Platform commission.
- Tutor payout calculations.
- Tutor payout records.
- Refunds.
- Cancellation charges.
- Financial reporting.

The 15% platform markup is an initial pricing rule. Actual commission settlement and payment accounting must be designed separately when payment processing is introduced.

## 23.2 Future video classroom

Potential functionality:

- Video session creation.
- Meeting links.
- Tutor and student access.
- Attendance tracking.
- Session status.
- Recording support where permitted.
- Session history.

The future video system must integrate with the existing booking records and centralized backend.

Do not build fake video functionality in the initial release.

---

# 24. Development rules for Claude Code

These rules apply throughout the project.

1. Read this specification before starting work.
2. Work directly inside the existing `mschools` directory.
3. Inspect existing files before changing anything.
4. Follow the database-first development approach.
5. Maintain one centralized backend.
6. Maintain one shared database.
7. Keep backend business logic independent of the frontend.
8. Use TypeScript throughout the application.
9. Use version-controlled database migrations.
10. Do not introduce unnecessary dependencies.
11. Do not create duplicate implementations of business logic.
12. Do not hardcode secrets.
13. Do not trust frontend-supplied permissions or prices.
14. Test all important business rules.
15. Document architectural decisions.
16. Maintain consistent naming conventions.
17. Keep modules logically separated.
18. Do not implement payment or video conferencing in the initial scope.
19. Do not skip phases.
20. Do not proceed to a new phase without reporting the previous phase's results and receiving approval.

## 24.1 Before modifying files

Claude Code must:

- Inspect the current repository.
- Identify existing files.
- Identify existing dependencies.
- Identify existing environment configuration.
- Check for potential conflicts.
- Explain the planned changes.

## 24.2 At the end of each phase

Claude Code must report:

- What was implemented.
- Files created.
- Files modified.
- Database changes.
- Migrations created and executed.
- Dependencies added.
- Commands executed.
- Tests performed.
- Build results.
- Known issues.
- Manual configuration still required.
- Recommended next phase.

Claude Code must wait for approval before proceeding.

---

# 25. Initial Claude Code prompt

After saving this specification, give Claude Code the following prompt.

```text
We are building a project named mschools.

The project directory already exists and is currently open
in Visual Studio Code.

You must work directly inside the existing mschools folder.

Do not create another parent directory or a nested
mschools directory.

First inspect the existing repository and preserve any
useful files or configurations.

Read the entire document:

docs/IMPLEMENTATION_SPEC.md

This document is the authoritative technical specification
for the project.

There are three non-negotiable architectural principles:

1. Database-first development.
2. One centralized Fastify backend and one shared
   PostgreSQL database serving web and future native
   Android and iOS applications.
3. Four distinct roles:
   USER, TUTOR, ADMIN and SUPER_ADMIN.

The web application must communicate with the centralized
backend API.

Future React Native applications must consume the exact
same backend API.

Do not place core business logic inside the Next.js
frontend.

Do not create separate web and mobile backends.

For now, perform the following tasks only:

PHASE 0:
- Inspect the existing repository.
- Establish the project foundation.
- Configure the monorepo.
- Prepare the web application.
- Prepare the centralized backend.
- Configure shared packages.
- Prepare documentation.
- Configure environment variable templates.

PHASE 1 PREPARATION:
- Analyze the complete platform requirements.
- Design the full relational database architecture.
- Identify entities, relationships, constraints and indexes.
- Define the role and permission model.
- Prepare the migration strategy.
- Document the proposed schema.

Database design must precede frontend feature development.

Do not start building tutor application pages,
booking pages, course pages or other frontend features.

Do not implement payment processing or video conferencing.

Before implementing anything, summarize the existing
repository and your proposed implementation plan.

After completing the approved work:
- Run the available builds and tests.
- Report all files created and modified.
- Report all dependencies installed.
- Report database and migration status.
- Report any errors.
- Report manual setup requirements.
- Explain what is ready for the next phase.

Do not proceed beyond the approved scope.

Wait for my approval before continuing.
```

---

# 26. Project completion criteria

The initial platform architecture will be considered successful only when all the following conditions are met.

## Architecture

- [ ] Project exists in the original `mschools` directory.
- [ ] Monorepo is configured.
- [ ] Web and backend are separate applications.
- [ ] Centralized Fastify backend is functional.
- [ ] One shared PostgreSQL database is configured.
- [ ] Future React Native applications can use the same backend.
- [ ] Shared packages are properly organized.

## Database

- [ ] Database-first design is documented.
- [ ] Core relational schema is implemented.
- [ ] Relationships and constraints are established.
- [ ] Migrations are version-controlled.
- [ ] Seed system is configured.
- [ ] Database documentation is complete.

## Roles and security

- [ ] USER role is implemented.
- [ ] TUTOR role is implemented.
- [ ] ADMIN role is implemented.
- [ ] SUPER_ADMIN role is implemented.
- [ ] Backend authorization is enforced.
- [ ] Administrative actions are audited.
- [ ] Private documents are protected.

## Business functionality

- [ ] User management works.
- [ ] Tutor application workflow works.
- [ ] Admin approval works.
- [ ] Tutor profiles work.
- [ ] Services and pricing work.
- [ ] 15% markup is calculated on the backend.
- [ ] Scheduling works.
- [ ] Booking management works.
- [ ] Course management works.
- [ ] Enrollment and progress tracking work.
- [ ] Notifications work.

## Future compatibility

- [ ] Web uses the centralized backend.
- [ ] Mobile can use the same API.
- [ ] No platform-specific duplication of core business logic.
- [ ] Payment integration can be added later.
- [ ] Video conferencing can be added later.

---

# Final architectural directive

Build mschools as a **database-first, API-driven, multi-platform tutoring and learning ecosystem**.

The centralized backend is the heart of the platform.

The web application is one client of that backend. Future native Android and iOS applications will be additional clients of the same backend.

All platforms must share the same database, authentication infrastructure, authorization rules, business logic and API contracts.

Prioritize a sound architecture, reliable data integrity, modular implementation and maintainability over rushing to build frontend features.

This specification is the master reference for the development of mschools.
