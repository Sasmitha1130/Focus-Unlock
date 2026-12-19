# Focus Unlock — API Documentation

Base URL (dev): `http://127.0.0.1:4000` (proxied from Vite at `http://localhost:5173/api`).  
Auth: HTTP-only cookie `fu_token` or `Authorization: Bearer <token>`.

## Health & Protected Files
- `GET /api/health` — Returns `{ status: "ok", service: "focus-unlock-api" }`.
- `GET /uploads/:filename` *(Auth required)* — Serves uploaded avatars (any authenticated user) and private evidence files (owner or assigned reviewer only).

## Authentication & Profile (`/api/auth`)
- `GET /session` — Safe session check returning `{ user: null }` or `{ user }`.
- `GET /me` *(Auth)* — Returns current authenticated user + profile (`401` if unauthenticated).
- `POST /signup` — Body: `{ email, password, name, role? }`.
- `POST /login` — Body: `{ email, password }`.
- `POST /demo-login` — Authenticates seeded demo student (`aarav@focusunlock.edu`).
- `POST /logout` — Clears auth cookie.
- `POST /forgot-password` — Generates demo reset token (returned in response when SMTP is absent).
- `POST /reset-password` — Body: `{ token, newPassword }`.
- `PUT /onboarding` *(Auth)* — Saves academic goals, target, schedule, subjects, or `{ skip: true }`.
- `PUT /profile` *(Auth)* — Updates profile, daily target, focus duration, allowance, AI tone, themeMode.
- `POST /avatar` *(Auth, multipart `avatar`)* — Uploads PNG/JPG/WEBP up to 2MB.
- `PUT /password` *(Auth)* — Changes password with current password check.
- `DELETE /account` *(Auth)* — Body: `{ password, confirmText: "DELETE" }`. Shared demo accounts protected.

## Dashboard & Analytics
- `GET /api/dashboard` *(Auth)* — Returns KPIs, weighted unlock progress, active tasks, deadlines, today's schedule, real 7-day chart, challenges, activity, insights.
- `GET /api/analytics?range=daily|weekly|monthly` *(Auth)* — Returns DB-backed trends, subject & category performance, distraction patterns, and recommendations.

## Tasks (`/api/tasks`)
- `GET /` — List user's tasks with subtasks & evidence.
- `POST /` — Create task (rejects `status: "completed"` without evidence).
- `PUT /:id` — Update task (blocks `completed` / `progress: 100` without verified evidence).
- `PATCH /:id/status` — Change stage (returns `403` for `completed` without verified evidence).
- `POST /:id/duplicate` — Clone task & subtasks (resets to `todo`, 0%).
- `DELETE /:id` — Delete task owned by user.
- `POST /:id/subtasks` — Add subtask.
- `PATCH /subtasks/:subId` — Toggle subtask (caps progress at 95% if unverified).
- `POST /bulk` — Bulk `move` (`todo`/`in_progress`/`in_review`) or `delete` (bulk `completed` returns `403`).

## Evidence & Reviews (`/api/evidence`, `/api/reviews`)
- `GET /api/evidence` — User's evidence history & verification results.
- `POST /api/evidence/upload` *(multipart `files`, max 5, 10MB each)* — Extracts text (`pdf-parse` v2 / `mammoth` / UTF-8), evaluates (AI or Rule-Based Demo), updates progress/unlock gate.
- `POST /api/evidence/:id/evaluate` — Re-evaluates existing evidence (idempotent reward points).
- `POST /api/evidence/:id/request-review` — Sends manual review request to eligible peer/teacher.
- `GET /api/reviews` — Incoming queue, outgoing history, eligibility status & reviewers list.
- `POST /api/reviews/:id/decide` — Body: `{ decision: "APPROVED" | "REJECTED" | "NEEDS_RESUBMISSION", feedback }`. Upserts `VerificationResult`.

## Smart Planner (`/api/planner`)
- `GET /?dateKey=YYYY-MM-DD` — Fetch schedule blocks.
- `POST /generate` — Rule-based conflict-free daily schedule generator with breaks & overload warning.
- `POST /blocks` — Create manual block (returns `409` on time overlap).
- `PATCH /blocks/:id` — Toggle completion / update actual minutes.
- `DELETE /blocks/:id` — Remove block.
- `POST /reschedule-unfinished` — Move unfinished study blocks to next day.

## Focus Mode (`/api/focus`)
- `GET /sessions` — Session history & completed non-break stats.
- `POST /sessions` — Log session (forces `actualMinutes: 0, completed: false` if abandoned).

## Assistant, Rewards, Groups, Friends, Notifications, Restrictions
- `GET /api/assistant/status` | `GET /api/assistant/history` | `DELETE /api/assistant/history` | `POST /api/assistant/chat`
- `GET /api/rewards` | `POST /api/rewards/challenges/:id/claim` | `POST /api/rewards/redeem`
- `GET /api/groups` | `POST /api/groups` | `POST /api/groups/join` | `POST /api/groups/:id/leave` | `POST /api/groups/:id/challenges`
- `GET /api/groups/friends` | `POST /api/groups/friends/request` | `POST /api/groups/friends/:id/respond`
- `GET /api/notifications` | `POST /api/notifications/sync-reminders` | `PATCH /api/notifications/:id/read` | `POST /api/notifications/read-all` | `PUT /api/notifications/preferences`
- `GET /api/restrictions` | `PUT /api/restrictions` | `POST /api/restrictions/use-entertainment` | `POST /api/restrictions/emergency-access` | `POST /api/restrictions/bypass-attempt` | `GET /api/restrictions/integration-contract`
