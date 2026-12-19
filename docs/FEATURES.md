# Focus Unlock — Features

## Implemented Full-Stack Features

1. **Authentication & Student Onboarding**
   - Registration (`STUDENT` / `TEACHER`), login, logout, HTTP-only cookie + Bearer JWT session persistence, `/api/auth/session` check.
   - 3-step onboarding (academic details, subjects, daily study target, focus duration, allowance, distraction categories, accountability partner) with Skip option.
   - Profile editing, profile photo upload (`POST /api/auth/avatar`), password change, password reset token flow (local demo display without SMTP), and safeguarded permanent account deletion (`DELETE /api/auth/account`).

2. **Dashboard**
   - Real-time DB metrics: weighted daily productivity score, customizable target (`60%–90%`), completed/pending/overdue tasks, today's focus time, current & longest streaks, reward points & level.
   - Weighted Entertainment Unlock Gate showing target, verified %, raw %, earned/used/remaining minutes, and a **"Use 10m Break"** action when unlocked.
   - Transparent weight breakdown, active tasks linking to evidence verification, upcoming deadlines, today's schedule, real 7-day Recharts productivity chart, daily/weekly challenges, recent audit activity, and honest rule-based insights.

3. **Task Management**
   - 10 categories: Written Assignment, Handwritten Notes, Coding Assignment, Lab Record, Project, PowerPoint Presentation, Reading/PDF/Textbook, Exam Preparation, Personal Study Goal, Custom Academic Task.
   - Create, View Drawer, Edit, Duplicate, Delete (with confirmation dialog), Bulk move/delete (bulk completion disabled), Subtasks (progress capped at 95% without verified evidence), Search, Filter, Sort, Recurring rules.
   - 4 views: Kanban Board (`To Do`, `In Progress`, `In Review`, `Completed`), List, Calendar, Timeline.
   - Strict completion enforcement: backend blocks `completed` / `progress: 100` without verified evidence (`403`), and the UI replaces the action with a clear **"Verify"** / **"Upload Evidence to Complete"** link.

4. **Evidence Submission & Verification**
   - Multi-file upload (PDF, DOCX, DOC, TXT, MD, code files, images; up to 5 files, 10MB max each) with upload progress bar and safe storage.
   - **Authenticated file serving** (`/uploads/:filename`): verifies requester owns the evidence or is an assigned peer/teacher reviewer (`401`/`403` otherwise).
   - Real document text extraction via **`pdf-parse` v2** (PDF) and **`mammoth`** (DOCX), plus UTF-8 text/code files.
   - Honest **Rule-Based Demo Evaluator** (when no paid AI key is configured): whole-word criteria keyword matching, ignores generic boilerplate words, does NOT reward long filenames or explanations, rejects empty/unrelated files, flags scanned PDFs/images/empty criteria as `MANUAL_REVIEW_REQUIRED`.
   - Re-evaluation (idempotent points — never duplicates rewards), resubmission, and manual peer/teacher review queue (`APPROVED` updates `VerificationResult` to `VERIFIED`).

5. **Smart Planner**
   - Rule-based priority & deadline scheduler with breaks, overload warnings, conflict/overlap rejection (`409`), manual block creation, completion tracking (planned vs actual), and 1-click **"Move Unfinished to Tomorrow"**.

6. **Focus Mode**
   - Circular SVG timer (`Pomodoro 25m`, `Short Break 5m`, `Long Break 15m`, `Focused Block 40m`, custom duration), task linking, distraction-free fullscreen mode.
   - **Persistent across page navigation & browser refreshes** (`TimerContext` + `localStorage` wall-clock end time) with a live countdown pill in the header.
   - Never counts paused, stopped, or 0-minute abandoned sessions as completed focus time.

7. **Entertainment Unlock & Distraction Control**
   - Weighted formula (`priority × difficulty × effortFactor × verificationCredit`) with anti-gaming guard for trivial tasks (`<10m` capped at `0.25x`).
   - Earned, Used, and Remaining break minutes persisted daily (`ProductivityProgress.dateKey`).
   - Blocked domain policies, strict mode, limited weekly emergency access with warning/consequence messages, bypass audit log, and `GET /api/restrictions/integration-contract` for separate Browser Extension / Android clients.

8. **AI Study Assistant**
   - Persistent DB chat history (`AssistantMessage`), clear history confirmation, suggested prompts, and 1-click creation of suggested tasks/planner blocks.
   - Clearly labelled Rule-Based Demo fallback when no live LLM key is configured.

9. **Rewards, Gamification, Friends & Groups**
   - Points, levels, streaks (current + longest), daily/weekly challenges, achievements, leaderboard, redeemable passes, unlock history.
   - Groups (create, join via invite code, leave, group challenges, member leaderboards) + Friends (request by email, accept/decline, privacy-safe public metrics only).

10. **Analytics, Notifications & Settings**
    - Daily/Weekly/Monthly analytics strictly from real DB records (zero hardcoded baseline arrays), subject-wise & category-wise performance, distraction patterns, and empty dataset handling.
    - Notifications with 12-hour unread deduplication, `"Check Reminders"` sync endpoint, read/unread filters, and preferences.
    - Settings tabs for Profile & Avatar, Targets/Theme/AI, Website & App Blocking, and Security/Account Deletion.
