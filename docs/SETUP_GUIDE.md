# Focus Unlock — Setup & Run Guide

## Prerequisites
- **Node.js** 20+ (verified on v26.12.1)
- **npm** 10+ (verified on 11.20.0)

## First-Time Setup
```powershell
cd "C:\Users\Sasmitha Moilla\Desktop\Focus-Unlock"
npm install
Copy-Item .env.example .env
npm run prisma:generate
npm run prisma:push
npm run prisma:seed
```

## Starting Both Servers (Development)
Run a single command to start both Express API (`http://127.0.0.1:4000`) and Vite React Frontend (`http://localhost:5173`):
```powershell
npm run dev
```

Or run them in two separate terminals:
```powershell
# Terminal 1 — Backend API (port 4000)
npm run dev:server

# Terminal 2 — Frontend Vite (port 5173)
npm run dev:client
```

## Demo Accounts
- **Student:** `aarav@focusunlock.edu` / `FocusDemo123!` (or click **Explore Demo Student Workspace** on `/welcome`)
- **Peer Mentor / Teacher Reviewer:** `diya@focusunlock.edu` / `FocusDemo123!`

## Verification Commands
```powershell
npm run lint          # Frontend + Backend strict TypeScript checks
npm test              # Vitest unit, evidence extraction, and API integration tests
npm run build         # Vite production build
npm run build:server  # Express TypeScript build
```

## Switching from SQLite to PostgreSQL (Optional)
1. Change `provider = "postgresql"` in `server/prisma/schema.prisma`.
2. Update `DATABASE_URL` in `.env`.
3. Run `npm run prisma:migrate` and `npm run prisma:seed`.
