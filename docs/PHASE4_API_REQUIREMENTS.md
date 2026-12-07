# Phase 4 Backend API Requirements (Chaitanya's Track)

All `/api/faculty/*` endpoints must require a verified server-side session (`Principal`) with `require_roles('faculty', 'admin')` (and `'ta'` where permitted) and return `403 Forbidden` to students. Anonymous Doubt Hub authorship must never be returned in named analytics or student drill-down endpoints.

## 1. Faculty Class Insights

- **`GET /api/faculty/insights`**
  - Query params: `unit`, `topic_id`, `section`, `date_from`, `date_to`, `assessment_type`.
  - Response (`FacultyInsightsData`):
    - `enrolledStudents`, `activeStudents`, `totalQuestionsAttempted`, `overallMasteryPercent`, `averageAssessmentScore`
    - `recentActivity[]`: `{ id, summary, topicId, section, timestamp }`
    - `heatmapCells[]`: `{ topicId, unit, misconceptionId, affectedStudents, totalAttemptedStudents, percentage, severity, questionIds }`
    - `coRecords[]`: `{ co, unitNumbers, contributingTopics, questionCount, studentScores, averageScore }`
    - `students[]`: `{ userId, name, email, section, questionsAttempted, correctAttempts, incorrectAttempts, hintUsageCount, repeatedMisconceptionIds, topicMastery, lastPracticeAt, labNotebookCompleted, preLabCompleted }`

## 2. EL Project Tracker

- **`GET /api/faculty/projects`**: Returns `ELProjectBatch[]`.
- **`POST /api/faculty/projects`**: Validates exactly 3 unique enrolled student IDs/emails and 3 review phases (`Not Started` | `In Progress` | `Submitted` | `Under Review` | `Revision Required` | `Approved`); persists to Postgres and writes `audit_log`.

## 3. Assignments & Announcements

- **`GET /api/assignments`**: Returns published/closed assignments for students (and all statuses for faculty).
- **`POST /api/faculty/assignments`**: Validates `co` (`CO1`–`CO5`), `maxMarks > 0`, `deadline`, and persists assignment.
- **`POST /api/assignments/{id}/submit`**: Student submission (`answerText`, `attachmentName`); faculty grading updates `marks` and `feedback` and emits notification.
- **`GET /api/announcements`**: Returns published/due announcements.
- **`POST /api/faculty/announcements`**: Creates/updates/archives announcement (`normal` | `important` | `urgent`, `publishAt`) and emits notifications when published.

## 4. Pilot Metrics & AI Tutor Faculty Review

- **`GET /api/faculty/pilot-metrics`**: Returns aggregate counts (`onboardedStudents`, `activeUsers`, `questionsAttempted`, `practiceCompletionPercent`, `doubtsPosted`, `doubtsResolved`, `aiTutorQueries`, `preLabCompleted`, `labNotebookEntries`).
- **`GET /api/faculty/ai-review`**: Returns sampled real stored AI Tutor responses (`AITutorReviewItem[]`).
- **`POST /api/faculty/ai-review/{responseId}`**: Persists faculty reviewer ratings (`accuracyRating`, `relevanceRating`, `safetyRating`, `citationCorrect`, `failureCategory`, `comments`, `status`) and logs to `audit_log`.
