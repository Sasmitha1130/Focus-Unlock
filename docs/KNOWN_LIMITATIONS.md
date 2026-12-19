# Focus Unlock — Known Limitations & External Boundaries

1. **No Live Paid AI Key Configured by Default**
   - When `OPENAI_API_KEY` is blank or `AI_PROVIDER="demo"`, both **Evidence Verification** and **AI Study Assistant** run in **honest Rule-Based Demo Mode** (`mode: "DEMO"`).
   - Rule-based keyword matching checks whether extracted document words appear in configured criteria; it **cannot** judge semantic correctness, mathematical validity, code execution, or academic quality.
   - To enable live LLM verification/chat, set `AI_PROVIDER="openai"` and `OPENAI_API_KEY` in `.env` (never committed to git).

2. **Scanned PDFs, Handwritten Notes & Images (No OCR Engine Installed)**
   - Image uploads (`.png`, `.jpg`, `.jpeg`, `.webp`), scanned/image-only PDFs, legacy `.doc` files, and `.zip` archives cannot have text extracted locally without Tesseract/OCR or a vision LLM.
   - These files are honestly marked **`MANUAL_REVIEW_REQUIRED`** so a peer or teacher can review them rather than faking an automated score.

3. **No System-Wide OS App Blocking in Web Browser**
   - A standard web application running in Chrome/Edge/Safari cannot block desktop applications or installed Android/iOS apps.
   - Focus Unlock provides the backend restriction policy, earned/used/remaining break balance, bypass/emergency logs, and `GET /api/restrictions/integration-contract` for separate **Manifest V3 Browser Extension** and **Kotlin Android Companion App** clients. Those separate native clients are not bundled inside this web repository.

4. **Password Reset Email Delivery (No SMTP Server)**
   - Without SMTP credentials configured, `POST /api/auth/forgot-password` displays a local `demoResetToken` directly in the UI for testing password reset end-to-end.

5. **SQLite Local Database**
   - Configured with SQLite (`server/prisma/dev.db`) for zero-dependency local startup (PostgreSQL/`psql` was unavailable and Docker Desktop was stopped).
   - Prisma schema is fully compatible with PostgreSQL by changing `provider = "postgresql"` and updating `DATABASE_URL` in `.env`.
