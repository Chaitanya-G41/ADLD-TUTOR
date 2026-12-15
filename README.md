# CS234AI — ADLD & Computer Organization Tutor (RVCE)

Full-stack interactive study platform for RV College of Engineering course **CS234AI (Applied Digital Logic Design & Computer Organization)** covering Number Systems & Boolean Simplification, Combinational & Sequential Logic, Counters & FSMs, Computer Organization & ISA, and Processing, Memory & I/O.

## Repository Structure

```text
apps/
  web/                React 19 + TypeScript + Vite frontend (App shell, Interactive Syllabus Map, 15 simulators, Practice, Doubt Hub, AI Tutor, Pre-Lab, Faculty Portal)
  api/                FastAPI backend (Google @rvce.edu.in auth, practice grading, hints, mastery/SM-2, doubts, moderation, prelab, insights, admin)
content/
  seed/               Canonical CS234AI course data
    syllabus.json     5 units, 27 canonical topic IDs (U1-SIGNED .. U5-INTERRUPTS-DMA)
    questions.json    151 seeded questions mapped to canonical syllabus topic IDs
    misconceptions.json 28 misconception cards covering all 27 syllabus topics
    youtube-sources.json Verified source policy (awaiting official channel IDs)
packages/
  engines-ts/         TypeScript logic/architecture simulation engines + tests
  engines-py/         Python deterministic grading & verification engines + tests
docs/                 Phase plans, contrast verification, backend contracts, faculty guide, pilot plan
```

## Local Setup & Environment Variables

### Frontend (`apps/web`)
1. Copy `apps/web/.env.example` to `apps/web/.env` and set your Google OAuth Client ID:
   ```dotenv
   VITE_GOOGLE_CLIENT_ID=your-google-oauth-client-id.apps.googleusercontent.com
   ```
2. Install dependencies & build:
   ```bash
   npm ci --prefix apps/web
   npm run build --prefix apps/web
   npm run check:contrast --prefix apps/web
   npm run dev --prefix apps/web
   ```

### Backend (`apps/api`)
1. Configure `apps/api/.env` with Postgres URL (`DATABASE_URL`), session signing secrets, `GOOGLE_CLIENT_ID` matching `VITE_GOOGLE_CLIENT_ID`, and optional LLM credentials.
2. Run database migrations (`alembic upgrade head`) and start FastAPI on port `8000`. Vite proxies `/api/*` and `/readiness` requests cleanly in local development.

## Verification Commands

- Frontend production build & TypeScript check: `npm run build --prefix apps/web`
- WCAG 2.1 AA contrast gate (40 light + dark theme checks): `npm run check:contrast --prefix apps/web`
- TypeScript simulator engines test suite: `node packages/engines-ts/run-tests.mjs`
- Python deterministic engines test suite: `python -m unittest discover -v -s packages/engines-py`
- Seed question bank backend Pydantic validation:
  `python -c "from pathlib import Path; import sys; sys.path.extend(['apps/api', 'packages/engines-py']); from content import load_questions; print(len(load_questions(Path('content/seed/questions.json'))))"`

## Deployment & Backend / Faculty Integration Status

- **Integrated with `apps/api`:** Google Sign-In (`@rvce.edu.in`), CSRF cookies, section onboarding (`/api/auth/onboarding`), published practice questions, server-side grading, 4-level hint ladder, SM-2 mastery tracking, timed exam mode, faculty question authoring/publishing/CSV import (`/api/faculty/questions*`), Doubt creation/thread lookup/replies/reactions/verification/moderation, AI Tutor (`/api/tutor/ask`, feedback, kill switch), Pre-Lab Passport, Class Insights & CO attainment CSV (`/api/faculty/insights*`, `/api/faculty/co-attainment*`), Notifications, DPDP export/deletion, and Admin console.
- **Pending Backend Routes (`apps/api`):**
  - YouTube RSS queue & worker (`GET /api/faculty/videos`, `POST /api/faculty/videos/sync`, `PATCH /api/faculty/videos/{id}`, `GET /api/videos`)
  - Doubt thread feed listing (`GET /api/doubts/threads`) & attachment upload (`POST /api/doubts/attachments`)
  - Notification read acknowledgements (`POST /api/notifications/{id}/read`, `POST /api/notifications/read-all`)
  - Lab Notebook CRUD (`/api/lab-notebook*`)
  - Assignments (`/api/assignments*`), Announcements (`/api/announcements*`), EL Project Batches (`/api/faculty/projects*`)
  - Pilot Metrics & AI Tutor 100-Response Audit (`/api/faculty/pilot-metrics`, `/api/faculty/ai-review*`, `/api/faculty/pilot-feedback`)
- **Pending External / Faculty Inputs:**
  - Verified lecture hours per topic and verified Givone/Hamacher textbook sections in `content/seed/syllabus.json`
  - Verified YouTube channel IDs in `content/seed/youtube-sources.json`
  - Production `GOOGLE_CLIENT_ID` / `.env` provisioning and 30–50 student junior pilot execution + 100-reply AI review.
