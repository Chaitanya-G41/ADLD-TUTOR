# ADLD Tutor

Local development implementation of the supplied CS234AI project plan.

## Run

- Frontend: `cd apps/web`, `npm install`, `npm run dev` (PowerShell execution-policy restrictions: use `npm.cmd`).
- API: `python -m pip install -r apps/api/requirements.txt`, then `python -m uvicorn main:app --app-dir apps/api --reload`.
- Engine tests: `python -m unittest discover -s packages/engines-py`.
- Frontend check/build: `npm run build --prefix apps/web`.

## Implemented

Responsive course overview and five-unit syllabus; interactive four-bit ring, Johnson and directional shift register with rewind, playback and history; Python register and signed-add engines; API health scaffold.

## Remaining

This is an initial implementation, not the complete platform. PostgreSQL models/migrations, Google authentication, roles/TOTP/CSRF, shared engine parity, remaining simulators, practice grading, content import/editing, community, tutor retrieval, faculty/admin portals, worker, deployment, accessibility/e2e/load checks and PWA remain. No production readiness or 1,000-user claim is made.

Team inputs: OAuth configuration, hosting destination, approved lesson/question/viva seeds, faculty channel, roster policy and confirmed CPU ISA. See the original implementation plan and docs/decisions.md.

## Adding an engine or simulator

Follow `docs/engine-contract.md`. In short: a domain adds its own Python engine, TypeScript twin, tests and shared vectors, plus a folder under `apps/web/src/simulators/` that exports `simulator`. It appears at `/lab` automatically. Agents should also read `docs/agent-brief.md`.

Checks: `python -m unittest discover -s packages/engines-py`, `node packages/engines-ts/run-tests.mjs`, `npm run build --prefix apps/web`.
