# Focus Unlock — Architecture

## High-Level Structure

```text
Focus-Unlock/
├── src/                      # React 19 + TypeScript + Vite + Tailwind v4
│   ├── components/
│   │   ├── layout/           # AppLayout, Sidebar, Header (with live timer pill)
│   │   └── ui/               # Button, Card, Badge, ProgressBar, CircularProgress, ConfirmDialog
│   ├── context/
│   │   ├── AuthContext.tsx   # Auth session, profile, themeMode
│   │   └── TimerContext.tsx  # Persistent Focus Timer (localStorage + API logging)
│   ├── pages/
│   │   ├── auth/             # Welcome, Login, Signup, Forgot/Reset, Onboarding
│   │   └── *.tsx             # 11 authenticated workspace pages
│   └── services/api.ts       # Credentialed fetch wrapper with ApiError
├── server/
│   ├── prisma/
│   │   ├── schema.prisma     # SQLite (PostgreSQL-ready) relational schema
│   │   ├── dev.db            # Local SQLite database
│   │   └── seed.ts           # Demo student (Aarav) & mentor (Diya) seed script
│   ├── uploads/              # Evidence files & avatars (auth-protected serving)
│   └── src/
│       ├── config/env.ts     # Environment loader
│       ├── lib/prisma.ts     # Singleton Prisma client
│       ├── middleware/auth.ts# JWT + HTTP-only cookie guard
│       ├── routes/           # 13 Express 5 REST routers
│       └── services/
│           ├── aiService.ts      # pdf-parse v2, mammoth, Demo & optional OpenAI eval
│           ├── audit.ts          # Audit logs, deduped notifications, unique XP, streaks
│           ├── progressEngine.ts # Pure weighted progress & anti-gaming algorithm
│           └── progressHelper.ts # DB recompute & daily unlock history persistence
└── tests/                    # Vitest + Supertest automated suites
```

## Key Architectural Decisions

- **No Paid APIs Required**: Runs completely locally with SQLite, `pdf-parse` v2, `mammoth`, and honest rule-based fallbacks. Live OpenAI LLM evaluation activates only when `AI_PROVIDER` is not `"demo"` and `OPENAI_API_KEY` is provided.
- **Security Boundaries**:
  - Private evidence files under `/uploads/:filename` require authentication and verify ownership or reviewer assignment via `TaskEvidence` / `ReviewRequest`.
  - Passwords hashed with `bcryptjs` (salt rounds: 10); JWT tokens stored in HTTP-only `fu_token` cookie (and accepted via `Authorization: Bearer`).
  - Cross-user ownership enforced on every task, subtask, schedule, evidence, review, notification, and focus session query.
  - Idempotent reward ledger (`RewardTransaction` unique `(userId, sourceType, sourceId)`) blocks duplicate point claims on re-evaluation or repeated clicks.
- **Entertainment Blocking Boundary**:
  - The web app manages restriction state, bypass audit logs, and `GET /api/restrictions/integration-contract`.
  - Actual browser tab blocking and OS-level Android app blocking must be performed by separate Manifest V3 extension and Kotlin Android companion clients polling that contract.
