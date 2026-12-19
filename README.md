# Focus Unlock

**AI-Assisted Student Productivity, Accountability & Distraction-Control Platform**

> Complete genuine academic responsibilities—verified with real document evidence—to unlock your entertainment time.

---

## Quick Start

```powershell
cd "C:\Users\Sasmitha Moilla\Desktop\Focus-Unlock"
npm install
Copy-Item .env.example .env
npm run prisma:generate
npm run prisma:push
npm run prisma:seed
npm run dev
```

- **Frontend:** `http://localhost:5173`
- **Backend API:** `http://127.0.0.1:4000` (`GET /api/health`)

### Demo Accounts
- **Student:** `aarav@focusunlock.edu` / `FocusDemo123!` (or click **Explore Demo Student Workspace** on `/welcome`)
- **Peer Mentor / Teacher Reviewer:** `diya@focusunlock.edu` / `FocusDemo123!`

---

## Tech Stack
- **Frontend:** React 19, TypeScript, Vite 6, Tailwind CSS v4, Lucide Icons, Recharts, React Router 7
- **Backend:** Node.js, Express 5, Zod, JWT + HTTP-only cookies, `bcryptjs`, Multer, `pdf-parse` v2, `mammoth`
- **Database:** Prisma ORM + SQLite (`server/prisma/dev.db`; PostgreSQL-ready)
- **Tests:** Vitest + Supertest

## Verification Commands
```powershell
npm run lint          # Frontend + Backend strict TypeScript checks
npm test              # Unit, evidence extraction, security & API tests (15/15 passing)
npm run build         # Vite production build
npm run build:server  # Express TypeScript build
```

## Documentation
- [Project Completion Checklist](docs/PROJECT_COMPLETION_CHECKLIST.md)
- [Features](docs/FEATURES.md)
- [Architecture](docs/ARCHITECTURE.md)
- [API Documentation](docs/API_DOCUMENTATION.md)
- [Testing Report](docs/TESTING_REPORT.md)
- [Known Limitations](docs/KNOWN_LIMITATIONS.md)
- [Setup Guide](docs/SETUP_GUIDE.md)

## Honest Notes
- Runs completely free in **Rule-Based Demo Mode** with no paid API keys required. Live LLM mode is optional via `OPENAI_API_KEY` in `.env`.
- Browser-only web apps cannot block OS-level desktop or mobile apps; Focus Unlock exposes `/api/restrictions/integration-contract` for separate Manifest V3 Browser Extension and Android Companion clients.
