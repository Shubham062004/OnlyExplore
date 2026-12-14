# User plans and admin user management

## Database and onboarding

OnlyExplore stores `free` or `premium` in the existing MongoDB User collection. Plan metadata includes `planAssignedAt`, `planUpdatedAt`, `planUpdatedBy`, `planSource` and a revision. Each administrative change appends an audit record to the same document in the same atomic write as the plan change. The record contains the administrator ID, target user ID, previous plan, new plan, time and action. The revision prevents a stale confirmation or a competing request from overwriting a newer decision.

Email and phone password registrations receive Premium when the user record is created. A verified Google identity receives the same default on creation. Google sign-in reuses the normalized email account on first link and tracks the Google account ID for subsequent sign-ins. Concurrent first sign-ins use the existing uniqueness constraints. An existing account's password verification remains independent of the verified Google identity.

The session reads the account plan from MongoDB by authenticated user ID. Client session updates and itinerary request bodies cannot choose a plan. The profile update endpoint rejects role and plan fields. Existing features retain their current access rules, and plan assignment uses no payment flow.

## Legacy migration

The read-only MongoDB census found **12 accounts**, with **5 Free** and **7 Premium** under the new policy. One account already stored a canonical Free plan. Eleven require legacy normalization, including four Free accounts and seven Premium accounts. The census found zero duplicate normalized-email groups.

The policy preserves explicit Free and Premium plans. A legacy `pro` value maps to Premium. Legacy `role: "free"` remains Free when the plan is missing. Other unassigned accounts receive Premium. These values apply immediately in account reads and the admin dashboard. A successful sign-in saves the canonical value for a legacy account, preserves existing plan metadata, and leaves concurrent administrator changes intact. The configured database census performed no bulk writes.

## Admin dashboard and APIs

The **Users** tab at `/admin/users` provides name or email search, Free and Premium filtering, registration-date sorting, and pagination. Account details include recorded login providers, contact verification status, and the plan audit history. Legacy accounts without recorded provider information display Unknown until an authenticated login records a provider. The upgrade and downgrade controls require confirmation and refresh the table or details after a successful change.

| Endpoint | Purpose |
| --- | --- |
| `GET /api/admin/users` | Search, filter and page through the user directory |
| `GET /api/admin/users/:id` | Read account details and paginated plan history |
| `PATCH /api/admin/users/:id` | Apply a confirmed plan change using the expected revision |

The existing NextAuth administrator identity authorizes every endpoint and admin page on the server. Anonymous API requests return 401 and ordinary accounts receive 403. The plan endpoint validates the user ID and accepts only `plan` and `revision`. Directory and detail projections exclude credentials and authentication tokens.

## Verification

- TypeScript, the production build, scoped ESLint and the Git whitespace check passed.
- A disposable localhost MongoDB instance and a local production server exercised registration with attempted privilege fields, Premium signup, credential sign-in through OTP, anonymous and ordinary-user access controls, and attempted profile and session privilege changes.
- Verified Google profile fixtures exercised account creation, an email/password account link, two concurrent first sign-ins, mismatch rejection and duplicate email registration. Live Google consent was outside the isolated fixture run.
- The integration test covered legacy Free, default and manually sourced Premium accounts. It verified admin upgrade and downgrade, a conflict between competing writes, audit records, session refresh, and Free access after logout and re-login.
- The MongoDB census queried aggregate counts. Account writes in the integration test were isolated from the configured database.
