# Notifications and automation

The backend decides what happened and who hears about it. A change, its notifications, its queued emails and its automation event are written in one transaction, so none can exist without the others. A worker inside the backend process then sends the emails and events.

## Events

| Event                                             | Recipient                                | Email                             |
| ------------------------------------------------- | ---------------------------------------- | --------------------------------- |
| `account.registered`                              | The new user                             | Always                            |
| `account.suspended`, `account.reactivated`        | The user                                 | Always                            |
| `account.role_granted`, `account.role_revoked`    | The user                                 | Always                            |
| `application.received`                            | The applicant                            | Always                            |
| `application.submitted`                           | All active admins and superadmins        | Always                            |
| `application.under_review`                        | The applicant                            | No                                |
| `application.info_requested`                      | The applicant                            | Always                            |
| `application.info_answered`                       | The admin who asked                      | Always                            |
| `application.approved`, `application.rejected`    | The applicant                            | Always                            |
| `booking.confirmed`                               | Student and tutor                        | Optional                          |
| `booking.cancelled`                               | The other side, or both after an admin   | Optional                          |
| `booking.reminder`                                | Student and tutor, about 24 hours before | Optional                          |
| `course.enrolled`                                 | The student                              | Optional                          |
| `course.student_joined`                           | The tutor                                | No                                |
| `course.updated` (new lessons, once a day)        | Enrolled students                        | Optional                          |
| `course.hidden`, `course.shown`                   | The tutor                                | Always                            |
| `course.access_removed`, `course.access_restored` | The student                              | Optional                          |
| `announcement`                                    | Everyone or all tutors                   | Optional, if the admin chooses it |

- Users switch optional emails off in their profile. Notifications in the app are always shown.
- Reasons and notes are never in a notification or email. The text says where to read them.
- Times are in the recipient's own time zone.

The functions are in `apps/backend/src/modules/notifications/events.ts`. To add an event, write a function there and call it inside the transaction of the change.

## Email with Resend

1. Create a [Resend](https://resend.com) account and verify a domain that you own.
2. Create an API key that can only send emails.
3. Set `RESEND_API_KEY` and `EMAIL_FROM` in `.env`, and restart the backend.

Without a key, emails are marked as `SKIPPED` and nothing is sent later. Sign-up confirmation and password emails come from Supabase Auth, not from here.

## Events for n8n

n8n receives events for work outside the platform, such as a message in a team chat or a report. It is optional, and the platform never waits for it or depends on it. Notifications and permissions stay in the backend.

| Type                                                                             | Data                                                 |
| -------------------------------------------------------------------------------- | ---------------------------------------------------- |
| `user.registered`                                                                | `userId`                                             |
| `application.submitted`, `application.approved`, `application.rejected`          | `applicationId`                                      |
| `booking.confirmed`, `booking.cancelled`, `booking.completed`, `booking.no_show` | `bookingId`, `startsAt`, `durationMinutes`, `status` |
| `course.published`                                                               | `courseId`                                           |
| `course.enrolled`                                                                | `courseId`, `enrollmentId`                           |

Each event is a `POST` request:

```json
{
  "id": "0b0f5f0e-6c0e-4b43-9d4f-3f1f6f3f3c11",
  "type": "booking.confirmed",
  "occurredAt": "2027-01-10T09:00:00.000Z",
  "data": {
    "bookingId": "5a3c1f0e-1f0b-4f43-8d4f-1f1f6f3f3c22",
    "startsAt": "2027-01-12T09:00:00.000Z",
    "durationMinutes": 60,
    "status": "CONFIRMED"
  }
}
```

Events contain record IDs and times, and no names or contact details. An event can arrive more than once or out of order. Use `id` to ignore repeats.

### Setup

1. In n8n, import [n8n/mschools-events.json](n8n/mschools-events.json).
2. Create a **Header Auth** credential with the name `X-Webhook-Secret` and a long random value, and select it in the first node.
3. Replace the steps named "Replace: …" with your own, then publish the workflow.
4. Set `N8N_WEBHOOK_URL` to the production URL of the first node and `N8N_WEBHOOK_SECRET` to the same random value, and restart the backend.

Apply all migrations before step 4. Events that happen before n8n is configured are not sent later. The example was tested with n8n 3.7.9.

## Delivery

- The worker looks for work every 10 seconds. Several backend processes can run at the same time without sending anything twice.
- A failed delivery is tried again after 1, 5, 30 and 120 minutes, and is then marked as `FAILED`. A request that can never succeed, such as one with an invalid address, is not repeated.
- A repeated email has the same idempotency key, so Resend sends it once.
- Emails older than 24 hours are skipped.
- Logs contain the ID of a failed delivery and the status code, but no address or text.

To see what failed:

```sql
select id, attempts, last_error, updated_at from notification_deliveries where status = 'FAILED';
select id, type, attempts, last_error, updated_at from automation_events where status = 'FAILED';
```

To send an item again, set `status` to `PENDING`, `attempts` to `0` and `next_attempt_at` to `now()`.
