# AI assistance

Four optional features use the Claude API. Without a key they are hidden, and the platform works as before.

| Feature            | Who                       | Sent to the AI service                                                           | Result                                                     |
| ------------------ | ------------------------- | -------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| CV summary         | Reviewers of applications | The newest CV of the application                                                 | Shown to the reviewer. No rating and no recommendation     |
| Profile suggestion | Tutors and admins         | Headline, biography, methodology and an optional wish                            | Fills the form if the tutor accepts it. The tutor saves it |
| Tutor suggestions  | Signed-in users           | The student's description, and public details of up to 100 tutors, without names | Up to three listed tutors with a reason                    |
| Support assistant  | Signed-in users           | The conversation and the help texts                                              | An answer. It cannot see the account                       |

## Limits by design

- The model has no tools, so it cannot read the database, change a record, or grant or decide anything. A person uses or ignores each answer.
- The backend checks the shape of every answer. A recommended tutor must be in the list that the backend sent.
- Text from users and files is marked as information, not as instructions. If a text still misleads the model, the only effect is a wrong text on one screen.
- Answers and conversations are not stored in the database.
- Each user can make 30 requests an hour. Each backend process counts separately.
- Each CV summary is written to the audit log as a sensitive entry before the CV is sent.
- The log contains the status of a failed request, but no text of the user.

## Setup

1. Create an API key in the [Claude Console](https://platform.claude.com) and set a monthly spend limit there.
2. Set `AI_PROVIDER_API_KEY` in `.env`, and restart the backend.

`AI_MODEL` is `claude-opus-5-6` by default. This model needs an organization that allows 30-day data retention.

If the model declines a harmless request, the service lets another Claude model answer it within the same request.

## Before using it with real people

CVs contain personal data, and with this feature they go to another company. Mention the AI service in the privacy policy, and check which agreement and legal basis your countries require. The application form shows a notice next to the upload while AI is on. Applicants who applied before that have not seen it.

## Code

- `apps/backend/src/services/ai.ts`: the only file that knows the provider. Another provider needs another `AiClient`.
- `apps/backend/src/modules/ai/ai.service.ts`: instructions and answer shapes.
- `HELP_TOPICS` in `packages/constants`: the help page and the only knowledge of the assistant. Update it when the platform changes.
