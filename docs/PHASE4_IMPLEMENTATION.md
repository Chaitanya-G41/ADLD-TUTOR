# Phase 4 Implementation — ADLD Tutor & Virtual Lab (Nemitha's Track)

This document summarizes the Phase 4 frontend implementation extending Phases 1–3 under `apps/web/`.

## Features Implemented

1. **Faculty Class Insights Dashboard (`/faculty/insights`)**
   - KPI overview (enrolled students, active students, questions attempted, overall mastery %, average assessment score, highest misconception topic, recent class activity).
   - Filters for Unit, Topic, Department/Section (`CSE`, `CD`, `CY`, `AIML`), Date range, and Assessment type (`practice`, `assignment`, `prelab`).
   - **Misconception Heatmap** (`MisconceptionHeatmap.tsx`) mapped to `content/seed/misconceptions.json` with clickable cell inspection and topic revision links.
   - **CO Attainment Dashboard** (`COAttainmentPanel.tsx`) for `CO1`–`CO5` with configurable faculty attainment threshold (`30%`–`90%`, default `60%`), bar visualization, and documented formula.
   - **Student Performance Drill-Down** (`StudentDrilldown.tsx`) excluding anonymous Doubt Hub posts.
   - Explicit distinction between `Live API Data`, `Awaiting Backend Analytics` empty state, and opt-in `Demo Preview Dataset`.

2. **EL Project Tracker (`/faculty/projects`)**
   - Strictly enforces **3 unique `@rvce.edu.in` students per batch** and tracks **3 configurable review phases** (`Not Started`, `In Progress`, `Submitted`, `Under Review`, `Revision Required`, `Approved`).
   - Progress overview counters (`Total Batches`, `In Progress`, `Awaiting Review`, `Fully Approved`, `Overdue`) and interactive 3-phase timeline detail editor with marks, feedback, revision request validation, and approval actions.

3. **Assignments & Announcements**
   - Faculty management: `/faculty/assignments` (`FacultyAssignmentsPage.tsx`) and `/faculty/announcements` (`FacultyAnnouncementsPage.tsx`).
   - Student views: `/assignments` (`StudentAssignmentsPage.tsx`) and `/announcements` (`StudentAnnouncementsPage.tsx`).
   - Integrated directly with the existing header `NotificationBell` via `apps/web/src/services/notifications.ts`.

4. **Pilot Readiness & AI Tutor 100-Response Faculty Review**
   - `/faculty/pilot` (`PilotReadinessPage.tsx`): Junior pilot workflow checklist, live metric slots (zeroed until backend connected), and participant feedback log.
   - `/faculty/ai-review` (`AITutorReviewPage.tsx`): Faculty audit queue for stored AI Tutor responses (`Pending`, `Approved`, `Needs Improvement`, `Incorrect`), rating 1–5 for Accuracy/Relevance/Safety, citation verification, failure categorization, and aggregate metrics.

5. **Role Guarding**
   - `FacultyRoleGate.tsx` blocks student and guest preview sessions from viewing `/faculty/insights`, `/faculty/projects`, `/faculty/assignments`, `/faculty/announcements`, `/faculty/pilot`, and `/faculty/ai-review`.

## Routes Added

- `/faculty/insights` — Faculty Class Insights Dashboard
- `/faculty/projects` — EL Project Tracker (3-student batches, 3 phases)
- `/faculty/assignments` — Faculty Assignments Manager
- `/faculty/announcements` — Faculty Announcements Manager
- `/faculty/pilot` — Pilot Readiness Tracker
- `/faculty/ai-review` — AI Tutor 100-Response Faculty Review
- `/assignments` — Student Assignments view & submission
- `/announcements` — Student Announcements feed

## Components & Services Created

- Services: `apps/web/src/services/insights.ts`, `projects.ts`, `assignments.ts`, `announcements.ts`, `pilot.ts`
- Faculty components: `apps/web/src/components/faculty/FacultyRoleGate.tsx`, `MisconceptionHeatmap.tsx`, `COAttainmentPanel.tsx`, `StudentDrilldown.tsx`
- Pages: `apps/web/src/pages/faculty/FacultyInsightsPage.tsx`, `ELProjectsPage.tsx`, `FacultyAssignmentsPage.tsx`, `FacultyAnnouncementsPage.tsx`, `PilotReadinessPage.tsx`, `AITutorReviewPage.tsx`, `apps/web/src/pages/StudentAssignmentsPage.tsx`, `StudentAnnouncementsPage.tsx`

## API Dependencies & Known Limitations

- Chaitanya's `apps/api/` currently implements `/health`, `/readiness`, `/api/syllabus`, `/api/questions`, and `/api/faculty/health`.
- Phase 4 endpoints documented in [PHASE4_API_REQUIREMENTS.md](./PHASE4_API_REQUIREMENTS.md) are not yet present on `apps/api/`, so EL batches, assignments, announcements, pilot notes, and AI review edits currently use `localStorage` preview fallbacks when backend endpoints return `404`.
- Class Insights and Pilot Metrics show empty states by default and never fabricate student analytics.

## Verification Results

- `npm.cmd run build --prefix apps/web` (`tsc && vite build`): Passed (`115` modules transformed, built in `1.40s`).
- `python -m unittest discover -s packages/engines-py`: Passed (`20` tests OK).
- `python -m unittest discover -s apps/api`: Passed (`3` tests OK).
- `node packages/engines-ts/run-tests.mjs`: Passed (`2/2` engine test files passed).
- JSON validation across `content/seed/*.json` and `packages/step-trace/*.json`: Passed (`7` files valid).

