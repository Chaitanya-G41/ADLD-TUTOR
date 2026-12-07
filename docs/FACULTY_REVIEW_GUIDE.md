# Faculty Review Guide — ADLD Tutor & Virtual Lab

This guide covers all Phase 4 faculty workflows under `/faculty/*`.

## 1. Faculty Class Insights Dashboard (`/faculty/insights`)

- **Filters**: Narrow analytics by Unit, Topic ID (`U1-SIGNED` … `U5-INTERRUPTS-DMA`), Department (`CSE`, `CD`, `CY`, `AIML`), Assessment Type (`Practice`, `Assignments`, `Pre-Lab`), and Date Range.
- **Data Provenance Badge**: Always check the top badge (`Live API Data` vs `Awaiting Backend Analytics` vs `DEMO PREVIEW DATA`). Never cite Demo Preview numbers in department reports.

## 2. Interpreting Misconception Heatmaps

- Rows show syllabus topics (`topicId`); columns show core misconceptions from `content/seed/misconceptions.json` (such as `7483-inverted-carry`, `7447-active-low`, `booth-sign-extension`, `ieee754-bias-hidden-bit`).
- Each cell reports **percentage affected**, **student count (`affected/attempted`)**, and **severity (`low`, `medium`, `high`)**.
- Click any populated cell to inspect the underlying mental-model issue, linked question IDs, and jump straight to the topic's **Learn** page for class revision.

## 3. Interpreting CO Attainment (`CO1`–`CO5`)

- **Calculation Method**:
  - Every question (`apps/api/content.py`) and assignment carries an explicit `co` tag (`CO1`–`CO5`).
  - For each student with ≥1 assessed item in a CO, their CO score is the average percentage across those items.
  - Class CO attainment = `(students scoring ≥ threshold / total assessed students in that CO) × 100`.
- Use the **Student threshold** slider (`30%`–`90%`, default `60%`) to inspect how many students meet or fall below departmental attainment targets.

## 4. Reviewing EL Project Batches (`/faculty/projects`)

- Every EL batch requires **exactly 3 unique `@rvce.edu.in` students** and tracks **3 review phases**:
  1. Phase 1 — Problem Identification & Design
  2. Phase 2 — Implementation & Testing
  3. Phase 3 — Final Demonstration & Documentation
- Open a batch from the list to inspect student submission links/summaries, enter marks, write feedback, and click **Mark Under Review**, **Request Revision** (requires non-empty feedback), or **Approve Phase**.

## 5. Auditing AI Tutor Responses (`/faculty/ai-review`)

- Reviews load real logged student queries and AI responses from `/api/faculty/ai-review`.
- For each sampled response (target: 100 responses during pilot):
  1. Verify technical correctness (**Accuracy 1–5**) against Givone, Hamacher, and the CS234AI lab manual.
  2. Check syllabus alignment (**Relevance 1–5**) and hallucination/prompt-safety (**Safety 1–5**).
  3. Verify whether cited sections/pages actually exist (**Citations Correct?: Yes/No**).
  4. Tag any failure category and set status to `Approved`, `Needs Improvement`, or `Incorrect`.
