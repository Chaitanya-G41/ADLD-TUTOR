# CS234AI Pilot Plan (30–50 Junior Students)

## 1. Pilot Objectives

1. Validate end-to-end onboarding for RVCE students (`@rvce.edu.in` + DPDP consent + department selection).
2. Measure usability and correctness across interactive simulators (`/lab/*`), 5-step topic rails (`/topic/:topicId`), Practice + 4-level Hint Ladder (`/practice`), Doubt Hub (`/doubts`), Pre-Lab Passport (`/prelab`), and Lab Notebook (`/lab-notebook`).
3. Collect faculty audit data on 100 real AI Tutor responses (`/faculty/ai-review`) before full semester rollout.

## 2. Target Participants

- **Students**: 30–50 junior CS234AI / incoming semester students across `CSE`, `CD`, `CY`, and `AIML`.
- **Faculty & TAs**: Course faculty + assigned TAs reviewing Doubt Hub threads, EL batches, and AI Tutor logs.

## 3. Student Onboarding Checklist

1. Sign in via `/login` using a verified `@rvce.edu.in` Google Workspace account.
2. Read and accept the DPDP Act 2023 notice.
3. Confirm department (`CSE`, `CD`, `CY`, or `AIML`) on `/onboarding` if not pre-matched in roster.
4. Verify header role chip displays `STUDENT · <DEPT>`.

## 4. Pilot Activities

1. **Topic Exploration**: Open `/topic/U2-REGISTERS`, watch approved chaptered videos (when published), and step through the 4-bit register simulator in **Try**.
2. **Practice & Misconceptions**: Attempt at least one question per renderer type on `/practice`, verify the 4-level Hint Ladder lock behavior, and inspect triggered Misconception Cards.
3. **Doubt Hub & Snapshot**: Capture a simulator snapshot from `/lab/register` and post one structured doubt (testing both standard and anonymous posting).
4. **AI Tutor**: Ask 2–3 syllabus questions inside the Topic or Practice AI Tutor panel, rate helpfulness, and test `"Take this to Doubt Hub →"`.
5. **Pre-Lab & Notebook**: Complete the IC pinout quiz and truth-table check on `/prelab`, save one Data Recording Sheet, and create one experiment record in `/lab-notebook`.

## 5. Feedback Collection & Success Metrics

- Record real participant observations on `/faculty/pilot` (never fabricate participation).
- Track actual metrics via `/api/faculty/pilot-metrics`:
  - Onboarded students vs. active users
  - Practice attempt count & completion rate
  - Doubt Hub resolution rate & TA verification turnaround
  - Pre-Lab Passport & Lab Notebook completion counts
  - Faculty AI Tutor audit accuracy & citation correctness targets
