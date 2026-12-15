# Backend API Requirements & Contracts (Chaitanya's Track)

All `/api/faculty/*` endpoints require a verified server-side session (`Principal`) enforcing `faculty` / `admin` roles (and `ta` where specified) and must return `403 Forbidden` to students. All mutating endpoints require valid `X-CSRF-Token` validation and must never expose anonymous Doubt Hub author identities in named analytics.

## 1. YouTube RSS Sync & Video Review Queue

- **`GET /api/faculty/videos`** (`faculty` | `admin`): Returns `{ items: VideoQueueItem[] }`.
  - `VideoQueueItem`: `{ id, sourceId, youtubeVideoId, title, publishedAt, suggestedTopicId, assignedTopicId, status: 'pending_review' | 'published' | 'rejected', chapters: [{ time: 'mm:ss', seconds: number, label: string }] }`.
- **`POST /api/faculty/videos/sync`** (`faculty` | `admin`): Triggers RSS ingestion for verified `channel_id`s in `content/seed/youtube-sources.json`; returns `{ imported: number }`.
- **`PATCH /api/faculty/videos/{id}`** (`faculty` | `admin`): Body `{ assignedTopicId?, chapters?, status? }`; returns updated `VideoQueueItem`.
- **`GET /api/videos?topic={topicId}`** (authenticated or public student view): Returns `{ items: VideoQueueItem[] }` filtered strictly to `status === 'published'`.

## 2. Doubt Hub Feed & Image Attachments

- **`GET /api/doubts/threads`** (authenticated): Returns `{ threads: RawBackendThread[] }` ordered by most recent activity (`id, topic, title, resolved_post_id, hidden, created_at, posts[]`), with anonymous author masking applied on student/faculty views. *(Currently missing; only `GET /api/doubts/threads/{id}` exists in `apps/api/main.py`.)*
- **`POST /api/doubts/attachments`** (authenticated): Body `{ filename: string, data_url: string }` (or multipart PNG/JPG/WebP <= 2 MB); returns `{ url: string }`.
- **Update `POST /api/doubts/threads`**: Persist optional `image_url: string | null` returned by `/api/doubts/attachments`.

## 3. Notifications Acknowledgements

- **`POST /api/notifications/{id}/read`** (authenticated): Marks a notification read for the current user; returns `200 OK`.
- **`POST /api/notifications/read-all`** (authenticated): Marks all unread notifications read for the current user; returns `200 OK`.

## 4. Faculty Class Insights & CO Attainment

- **`GET /api/faculty/insights`** (`faculty` | `admin` | `ta`):
  - Currently `apps/api/main.py` filters by `section` only. Add server-side filtering for: `unit`, `topic_id`, `section`, `date_from`, `date_to`, `assessment_type` (`practice` | `assignment` | `prelab`).
  - Response fields consumed by `apps/web/src/services/insights.ts`: `total_attempts`, `enrolled_students`, `active_students`, `overall_mastery_pct`, `average_score`, `weakest_topics[]`, `hint_usage_by_topic[]`, `doubt_volume_by_topic`, `recent_activity[]`, `heatmap[]`, `co_attainment[]`, `students[]`.

## 5. Student Lab Notebook

- **`GET /api/lab-notebook`** (authenticated): Returns `{ entries: LabNotebookEntry[] }`.
- **`POST /api/lab-notebook`** (authenticated): Upserts `{ id, experimentNumber, experimentTitle, date, aim, icUsed, observations, snapshotId?, conclusion, updatedAt }`; returns saved entry.
- **`DELETE /api/lab-notebook/{id}`** (authenticated owner): Deletes entry; returns `200 OK`.

## 6. Assignments & Grading

- **`GET /api/assignments`** (authenticated): Students receive `'published' | 'closed'`; faculty receive all statuses. Returns `{ items: AssignmentItem[] }`.
- **`POST /api/assignments`** (`faculty` | `admin`): Upserts `{ id, title, description, unit, topicId, co, questionIds, deadline, maxMarks, status, updatedAt }`; notifies students on publish.
- **`DELETE /api/assignments/{id}`** (`faculty` | `admin`): Deletes assignment.
- **`GET /api/assignments/submissions?assignmentId=...`** (authenticated): Student sees own submissions; faculty see section submissions. Returns `{ submissions: AssignmentSubmission[] }`.
- **`POST /api/assignments/{id}/submit`** (authenticated): Accepts `{ id, assignmentId, answerText, attachmentName, submittedAt, status, marks, feedback }`; handles student submissions and faculty grading (`status: 'graded'`).

## 7. Announcements

- **`GET /api/announcements`** (authenticated): Students receive published/due announcements; faculty see all (`scheduled` | `published` | `archived`). Returns `{ items: AnnouncementItem[] }` with `readByMe`.
- **`POST /api/announcements`** (`faculty` | `admin`): Upserts `{ id, title, message, targetAudience, priority, publishAt, status, createdBy, createdAt }`.
- **`POST /api/announcements/{id}/read`** (authenticated): Marks announcement read for current user.

## 8. EL Project Batches

- **`GET /api/faculty/projects`** (`faculty` | `admin`): Returns `{ batches: ELProjectBatch[] }`.
- **`POST /api/faculty/projects`** (`faculty` | `admin`): Validates 3 unique `@rvce.edu.in` students + 3 `ELReviewPhase` items (`Not Started` | `In Progress` | `Submitted` | `Under Review` | `Revision Required` | `Approved`); writes `audit_log`.
- **`DELETE /api/faculty/projects/{id}`** (`faculty` | `admin`): Deletes batch; writes `audit_log`.

## 9. Pilot Metrics & AI Tutor Audit

- **`GET /api/faculty/pilot-metrics`** (`faculty` | `admin`): Returns real aggregated Postgres counts (`targetRange`, `onboardedStudents`, `activeUsers`, `questionsAttempted`, `practiceCompletionPercent`, `doubtsPosted`, `doubtsResolved`, `aiTutorQueries`, `preLabCompleted`, `labNotebookEntries`).
- **`GET /api/faculty/ai-review`** (`faculty` | `admin`): Returns real logged AI Tutor replies `{ items: AITutorReviewItem[] }`.
- **`POST /api/faculty/ai-review/{responseId}`** (`faculty` | `admin`): Saves reviewer rubric `{ accuracyRating, relevanceRating, safetyRating, citationCorrect, failureCategory, comments, status }` to Postgres + `audit_log`.
- **`GET /api/faculty/pilot-feedback`** & **`POST /api/faculty/pilot-feedback`** (`faculty` | `admin`): Persists structured `{ id, participantRole, category, summary, createdAt }` participant notes.

## 10. Admin Allowlist Removal

- **`DELETE /api/admin/allowlist/{email}`** (`admin` + verified TOTP + `X-CSRF-Token`): Removes `{email}` from `role_allowlist` (reverting future sign-ins for that user to `student`) and records `allowlist.remove` in `audit_log`.

