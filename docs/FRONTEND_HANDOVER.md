# Frontend Setup, Deployment & Handover Guide

## 1. Prerequisites
- Node.js 20+ (`npm.cmd` on Windows PowerShell where script execution policy restricts `npm.ps1`)
- Python 3.10+ with backend dependencies (`apps/api/requirements.txt`) for Pydantic schema validation and Python engine tests

## 2. Environment Configuration
Copy [apps/web/.env.example](file:///c:/Users/A%20S%20Nemitha/Desktop/ADLD-TUTOR/apps/web/.env.example) to `apps/web/.env`:
```dotenv
VITE_GOOGLE_CLIENT_ID=your-google-oauth-client-id.apps.googleusercontent.com
# Optional if frontend and FastAPI are hosted on separate origins:
# VITE_API_BASE_URL=https://api.example.edu.in
```
Ensure `GOOGLE_CLIENT_ID` in `apps/api/.env` matches `VITE_GOOGLE_CLIENT_ID` exactly so Google ID tokens validate on `POST /api/auth/google`.

## 3. Verification Commands
Run all automated frontend & content checks from the repository root:
```powershell
npm.cmd ci --prefix apps/web
npm.cmd run build --prefix apps/web
npm.cmd run check:contrast --prefix apps/web
npm.cmd run check:a11y --prefix apps/web
python -m unittest discover -v -s packages/engines-py
node packages/engines-ts/run-tests.mjs
python -c "from pathlib import Path; import sys; sys.path.extend(['apps/api', 'packages/engines-py']); from content import load_questions; print('Valid questions:', len(load_questions(Path('content/seed/questions.json'))))"
```

## 4. Question Bank Authoring for Uncovered Topics
`content/seed/questions.json` contains 151 seeded questions mapped to 13 of the 27 canonical topics in `content/seed/syllabus.json`. The remaining 14 topics (`U1-BOOTH`, `U1-DIVISION`, `U1-IEEE754`, `U1-KMAP`, `U1-QM`, `U4-ORG-PERF`..`U4-PIPELINING`, `U5-CONTROL`, `U5-CACHE`, `U5-INTERRUPTS-DMA`) have `0` questions until faculty author items using:
- [content/templates/missing-topics-question-template.csv](file:///c:/Users/A%20S%20Nemitha/Desktop/ADLD-TUTOR/content/templates/missing-topics-question-template.csv)
- [content/templates/missing-topics-question-template.json](file:///c:/Users/A%20S%20Nemitha/Desktop/ADLD-TUTOR/content/templates/missing-topics-question-template.json)
- Or directly via the **Syllabus Coverage Gaps** panel inside `/faculty/questions` (`QuestionEditorPage.tsx`).

Note: `apps/api/content.py` enforces `ConfigDict(extra='forbid')`. Do not add `misconceptionId` or `uiFormat` keys directly to `content/seed/questions.json`; question-to-misconception mappings live in `apps/web/src/content/questionMisconceptions.ts`.

## 5. Production Deployment & Reverse Proxy
1. Build static assets with `npm.cmd run build --prefix apps/web` (`apps/web/dist/`).
2. Configure Nginx / Caddy / reverse proxy:
   - Serve `apps/web/dist/` with SPA fallback (`try_files $uri $uri/ /index.html`).
   - Proxy `/api/*`, `/readiness`, and `/health` to FastAPI (`uvicorn main:app --app-dir apps/api`).
   - Preserve HTTPS and SameSite cookies (`credentials: 'include'`) and forward `X-CSRF-Token`.
3. Service Worker (`apps/web/public/sw.js` `adld-tutor-v2`) automatically bypasses caching for `/api/`, `/health`, `/readiness`, and cross-origin URLs (`accounts.google.com`).

## 6. Known Limitations & Troubleshooting
- **Pending Backend Endpoints:** Several Phase 3/4 routes return HTTP `404` until Chaitanya deploys them (see `docs/PHASE4_API_REQUIREMENTS.md`). Frontend pages surface explicit unavailable banners and never substitute `localStorage`.
- **Google OAuth Button Missing:** Verify `VITE_GOOGLE_CLIENT_ID` is defined at build/dev time (`Vite` embeds `VITE_*` variables during `vite build`) and verify `/readiness` shows `GOOGLE_CLIENT_ID` is set in `apps/api`.
- **Windows `apps/api` Tests Blocked by `orjson` DLL Policy:** Run `apps/api` full unit tests in Linux/CI (`ubuntu-latest`); Python engine tests (`packages/engines-py`) and `content.py` Pydantic validation run locally on Windows.
- **No Fabricated Course Inputs:** `content/seed/syllabus.json` hours/readings (`pending_verification`) and `content/seed/youtube-sources.json` `channel_id`s remain unset pending official faculty verification.
