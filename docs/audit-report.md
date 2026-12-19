# Deployment audit · d50a1c6

**Release blocked.** Baseline before application edits. The working tree includes a pre-existing Vite edit and private untracked documents. Exclude these and environment files from builds and commits. File references below are relative to apps/api and apps/web/src unless qualified. Static evidence establishes implementation shape only.

## Findings and reproduction

Severity | Reproduction and evidence | Proposed correction
---|---|---
Blocker | Configure DATABASE_URL and inspect main.py create_app. PostgresPracticeStore receives only questions. practice_postgres.py defaults session_factory to None and _run_async suppresses exceptions. The other four adapters contain SQL, contrary to the previous report. auth_postgres.py inherits store.py session lookup. | Use transactional DB reads and writes throughout, propagate failures and test cross-worker sessions and restart recovery.
Blocker | Compare both main.py GET faculty/insights handlers. First passes arbitrary section, second references undefined principal. Check drilldown against empty faculty_sections and inspect CO routes. | One route, explicit assignments, deny unassigned staff, filter every aggregate, detail and CSV before calculation.
Blocker | Trace admin login and verification in main.py. Secret generated internally with no enrolment route. | Authenticated first-use enrolment with confirmation, recovery and auditing.
Blocker | Inspect docker-compose.yml, apps/api/Dockerfile and .github/workflows/checks.yml. Fixed credentials, exposed ports, Vite development server, missing seed tree in image, worker module path differs from image layout, axe errors swallowed. | Separate production config, explicit copy allowlist, environment secrets, TLS, migration job, health gates and failing CI.
High | Request GET doubts/threads against main.py POST-only collection. services/doubts.ts also sends thread IDs to post reactions and uses localStorage. | Implement sanitized server lists and thread reactions, remove false success and test anonymous views by role.
High | Trace main.py tutor ask with body.hint_level, check tutor_postgres.py and vector_store.py. Retrieval code exists. Approved ingestion and live model not demonstrated. | Derive allowed level from attempts and exam, filter sources by approval and enforce flags, default to retrieval only.
High | Read store.py import_roster_csv with valid row then invalid semester. Mutation precedes conversion of later rows. delete_account retains email. Compare account export to model tables. | Validate all rows before transaction, return row errors, define retention and test full export/erasure.
High | Inspect main.py _enforce_rate_limit and ratelimit.py. Multiple routes already limited. asyncio.run and process memory fallback risk inconsistent enforcement. | Use one compatible Redis client lifecycle, test multiple workers and outages, enforce configured limits.
High | practice.py next_question sorts by mastery then difficulty with no history. _update_review_schedule starts at 2 then advances before due. unlock_hint permits direct 3 and keeps viewed across successes. | Rotate unseen items, anchor first due at two days, advance only when due, require ordered hints per learning cycle.
High | practice.py start_exam slices first N. submit_attempt lacks corresponding exam guard. submit_exam only records score. | Sample without replacement, guard feedback and hints, atomically record graded attempts once.
High | doubts.py add reply as asker, flag verified answer three times, inspect UTC date and sanitize A' or data:. | Guard state by author and verification, use India calendar boundaries, handle links separately from text.
High | Compare qm.py greedy best_count with kmap.py cover scoring by sum of sizes. Check cyclic covers against exhaustive term and literal minimization. CPU destination convention needs manual fixtures. | Implement exact cover in both twins with independent oracle. Earlier percentages and four programs remain unverified.
Medium | Compare cache.py and cache.ts validation with 256 in eight bits. | Reject overflow in both twins. Prior random trial count unverified.
Medium | Open SyllabusPage.tsx and SyllabusMap.tsx. Separate repeated units and drawer link to lab. App.tsx only singular topic URL. | One keyboard path, unit URL, Learn first, accessible outline.
Low | AdminConsolePage.tsx still describes allowlist DELETE as undeployed despite route. | Replace stale troubleshooting copy with actual HTTP error.

## Question bank

Node scan of content/seed/questions.json grouped by status, kind, topic and expected against syllabus.json. 151 total, 142 published, 9 draft, all ai_generated false. All topic IDs valid but only 13 of 27 represented. All 18 U4-prefixed IDs target U3 topics. 90 choice, zero options, 84 True, one False, five other responses. 138 items contain the case-insensitive expected substring in hints 1–3. This includes incidental digits and is a triage count only. No clearance inferred from status. Quarantine all pending provenance and faculty review. U1-BIN-02 exceeds width, U3-CNT-117 and 149 lack numeric inputs, U2-MUX-47 lacks wiring context, U2-IC-38 needs the precise part datasheet. Do not substitute unverified answers.

## Security and accessibility

Review auth.py verification, main.py session/CSRF dependencies, infra/Caddyfile and deployed cookie headers together. No live OAuth, proxy or TLS assurance. Test denial of forged roles, cross-section access, anonymous identity disclosure, unapproved resources and CSRF on each mutation. Restrict backup access. App.tsx has parent navigation. SyllabusMap.tsx tracks reduced motion, selection and panning. Verify focus return, keyboard parity, touch, 360 px reflow, visible logo, panel persistence, menu and both themes at runtime. Static checks cannot establish WCAG compliance.

## Baseline execution

Ubuntu Python 3.12 unittest discovery in packages/engines-py passed 316 tests. Docker Desktop failed metadata writes on both database image attempts. C drive reported 0.01 GB free. No load results or production certification.


## HTTP inventory

Static TypeScript call sites under apps/web/src vs decorators in apps/api/main.py. Braces mark parameters. Query strings omitted. A matching path does not establish payload, access or persistence. http.ts forwards input.

Method and path | Client | Registrations
---|---|---
`DELETE /api/account` | pages/AccountPage.tsx | 1
`DELETE /api/admin/allowlist/{}` | pages/faculty/AdminConsolePage.tsx | 1
`DELETE /api/assignments/{}` | services/assignments.ts | 1
`DELETE /api/faculty/projects/{}` | services/projects.ts | 1
`DELETE /api/lab-notebook/{}` | services/notebook.ts | 1
`GET /api/account/export` | pages/AccountPage.tsx | 1
`GET /api/admin/allowlist` | pages/faculty/AdminConsolePage.tsx | 1
`GET /api/admin/audit-log` | pages/faculty/AdminConsolePage.tsx | 1
`GET /api/admin/feature-flags` | pages/faculty/AdminConsolePage.tsx | 1
`GET /api/announcements` | services/announcements.ts | 1
`GET /api/assignments` | services/assignments.ts | 1
`GET /api/assignments/submissions` | services/assignments.ts | 1
`GET /api/auth/me` | api/auth.ts | 1
`GET /api/doubts/similar` | services/doubts.ts | 1
`GET /api/doubts/threads` | services/doubts.ts | Missing
`GET /api/doubts/threads/{}` | services/doubts.ts | 1
`GET /api/faculty/ai-review` | services/pilot.ts | 1
`GET /api/faculty/co-attainment` | services/insights.ts | 1
`GET /api/faculty/co-attainment.csv` | services/insights.ts | 1
`GET /api/faculty/health` | No direct call | 1
`GET /api/faculty/insights` | services/insights.ts | 2
`GET /api/faculty/insights/students/{}` | services/insights.ts | 1
`GET /api/faculty/lab/prelab/{}` | services/prelab.ts | 1
`GET /api/faculty/pilot-feedback` | services/pilot.ts | 1
`GET /api/faculty/pilot-metrics` | services/pilot.ts | 1
`GET /api/faculty/projects` | services/projects.ts | 1
`GET /api/faculty/questions` | api/practice.ts | 1
`GET /api/faculty/videos` | api/faculty.ts | 1
`GET /api/lab-notebook` | services/notebook.ts | 1
`GET /api/lab/prelab/{}` | services/prelab.ts | 1
`GET /api/lab/prelab/{}/sketch-url` | No direct call | 1
`GET /api/moderation/queue` | services/doubts.ts | 1
`GET /api/notifications` | services/notifications.ts | 1
`GET /api/practice/attempts` | api/practice.ts | 1
`GET /api/practice/mastery` | api/practice.ts | 1
`GET /api/practice/next` | No direct call | 1
`GET /api/practice/questions` | api/practice.ts | 1
`GET /api/practice/reviews` | api/practice.ts | 1
`GET /api/questions` | api/practice.ts | 1
`GET /api/syllabus` | No direct call | 1
`GET /api/videos` | api/faculty.ts | 1
`GET /content/seed/isa-profiles.json` | simulators/cpu/index.tsx | Missing
`GET /health` | No direct call | 1
`GET /readiness` | api/auth.ts | 1
`PATCH /api/faculty/videos/{}` | api/faculty.ts | 1
`POST /api/admin/allowlist` | pages/faculty/AdminConsolePage.tsx | 1
`POST /api/admin/doubts/reveal` | pages/faculty/AdminConsolePage.tsx | 1
`POST /api/admin/feature-flags` | pages/faculty/AdminConsolePage.tsx | 1
`POST /api/admin/roster/import-csv` | pages/faculty/AdminConsolePage.tsx | 1
`POST /api/admin/tutor/kill-switch` | pages/faculty/AdminConsolePage.tsx | 1
`POST /api/admin/users/{}/deactivate` | pages/faculty/AdminConsolePage.tsx | 1
`POST /api/announcements` | services/announcements.ts | 1
`POST /api/announcements/{}/read` | services/announcements.ts | 1
`POST /api/assignments` | services/assignments.ts | 1
`POST /api/assignments/{}/submit` | services/assignments.ts | 1
`POST /api/auth/admin/totp` | api/auth.ts | 1
`POST /api/auth/consent` | api/auth.ts | 1
`POST /api/auth/google` | api/auth.ts | 1
`POST /api/auth/logout` | api/auth.ts | 1
`POST /api/auth/logout-all` | No direct call | 1
`POST /api/auth/onboarding` | api/auth.ts | 1
`POST /api/doubts/attachments` | services/doubts.ts | 1
`POST /api/doubts/posts/{}/react` | services/doubts.ts | 1
`POST /api/doubts/posts/{}/verify` | services/doubts.ts | 1
`POST /api/doubts/threads` | services/doubts.ts | 1
`POST /api/doubts/threads/{}/posts` | services/doubts.ts | 1
`POST /api/doubts/threads/{}/solve/{}` | services/doubts.ts | 1
`POST /api/faculty/ai-review/{}` | services/pilot.ts | 1
`POST /api/faculty/pilot-feedback` | services/pilot.ts | 1
`POST /api/faculty/projects` | services/projects.ts | 1
`POST /api/faculty/questions` | api/practice.ts | 1
`POST /api/faculty/questions/import-csv` | api/practice.ts | 1
`POST /api/faculty/questions/{}/publish` | api/practice.ts | 1
`POST /api/faculty/videos/sync` | api/faculty.ts | 1
`POST /api/lab-notebook` | services/notebook.ts | 1
`POST /api/lab/prelab/{}` | services/prelab.ts | 1
`POST /api/lab/prelab/{}/sketch-upload-url` | No direct call | 1
`POST /api/moderation/posts/{}` | services/doubts.ts | 1
`POST /api/notifications/read-all` | services/notifications.ts | 1
`POST /api/notifications/{}/read` | services/notifications.ts | 1
`POST /api/practice/attempts` | api/practice.ts | 1
`POST /api/practice/check/cpu` | simulators/cpu/index.tsx | Missing
`POST /api/practice/exam/start` | api/practice.ts | 1
`POST /api/practice/exam/{}/submit` | api/practice.ts | 1
`POST /api/practice/questions/{}/hints/{}` | api/practice.ts | 1
`POST /api/tutor/ask` | services/tutor.ts | 1
`POST /api/tutor/messages/{}/feedback` | services/tutor.ts | 1

## Plan checklist

Line numbers refer to the root implementation plan at the audited commit. Each row assesses the indicated requirement as a whole. Partial includes unverified acceptance conditions.

Line | Requirement | Status | Evidence | Limitation or scope
---|---|---|---|---
11 | Course. CS234AI, Applied Digital Logic Design and Computer Organizat | Partial | content/seed/syllabus.json | Course and units present. Official hours, references and scale acceptance pending
13 | Syllabus in one line per unit. | Partial | content/seed/syllabus.json | Course and units present. Official hours, references and scale acceptance pending
15 | - Unit I, Arithmetic and Simplification: signed add/subtract, unsign | Partial | content/seed/syllabus.json | Course and units present. Official hours, references and scale acceptance pending
16 | - Unit II, Combinational and Sequential Logic: parallel and carry-lo | Partial | content/seed/syllabus.json | Course and units present. Official hours, references and scale acceptance pending
17 | - Unit III, Applications of Flip-Flops: ripple and synchronous count | Partial | content/seed/syllabus.json | Course and units present. Official hours, references and scale acceptance pending
18 | - Unit IV, Computer Organization and ISA: functional units, performa | Partial | content/seed/syllabus.json | Course and units present. Official hours, references and scale acceptance pending
19 | - Unit V, Processing Unit, Memory and I/O: instruction execution, co | Partial | content/seed/syllabus.json | Course and units present. Official hours, references and scale acceptance pending
21 | References. Givone, Digital Principles and Design (main reference fo | Partial | content/seed/syllabus.json | Course and units present. Official hours, references and scale acceptance pending
23 | The product. A single website for juniors that connects, for every s | Partial | content/seed/syllabus.json | Course and units present. Official hours, references and scale acceptance pending
25 | Scale and success. 800–1,000 users per batch, heavy use before inter | Partial | content/seed/syllabus.json | Course and units present. Official hours, references and scale acceptance pending
27 | Audiences. Student (the majority), Teaching Assistant (strong senior | Partial | content/seed/syllabus.json | Course and units present. Official hours, references and scale acceptance pending
31 | 1. Roles are decided by the server. Never trust the client for ident | Partial | auth.py | Server identity exists, section gaps
32 | 2. A deterministic engine decides correctness. The AI explains, hint | Partial | practice.py | Deterministic grading lacks CPU route
33 | 3. Simulations run in the browser. The server handles auth, content, | Partial | packages/engines-ts | Browser twins exist, parity pending
34 | 4. AI-generated content is labelled with the small notice in section | Wrong | content/seed/questions.json | No review provenance
35 | 5. No copyrighted textbook text or exercises. Link to chapters and s | Partial | git ls-files | No textbook approval inferred from private copies
36 | 6. Lab integrity. Never ship a downloadable complete CPU design. Too | Partial | lab.py, doubts.py | Audit downloads and moderation history
37 | 7. Nothing is silently deleted. Moderation actions are reversible an | Partial | lab.py, doubts.py | Audit downloads and moderation history
38 | 8. Content is data. Syllabus, topics, questions, hints, viva banks a | Partial | content/seed | Structured JSON, incomplete review gate
39 | 9. Calm, learner-first UI. Structured and readable, not flashy (sect | Partial | pages/SyllabusPage.tsx | Duplicate paths
45 | Learn, simulate, practice, use tutor  | Partial | main.py | Routes present, permission matrix needs role tests
46 | Post, answer, react in Doubt Hub  | Partial | main.py | Routes present, permission matrix needs role tests
47 | Flag content as Off-track  | Partial | main.py | Routes present, permission matrix needs role tests
48 | Moderate queue, restore or hide comments  | Partial | main.py | Routes present, permission matrix needs role tests
49 | Mark answer ✔ Verified, pin FAQ  | Partial | main.py | Routes present, permission matrix needs role tests
50 | Edit course content, questions, videos  | Partial | main.py | Routes present, permission matrix needs role tests
51 | Publish content, assignments, announcements  | Partial | main.py | Routes present, permission matrix needs role tests
52 | View class analytics  | Wrong | main.py | Duplicate unscoped insights
53 | Manage allow-lists, roles, feature flags, audit log  | Partial | auth.py, store.py | Allowlist and sessions, TOTP setup missing
55 | Role rules. | Partial | auth.py, store.py | Allowlist and sessions, TOTP setup missing
57 | - Everyone who signs in with a valid college account starts as Stude | Partial | auth.py, store.py | Allowlist and sessions, TOTP setup missing
58 | - Faculty and TA status comes only from an allow-list of emails mana | Partial | auth.py, store.py | Allowlist and sessions, TOTP setup missing
59 | - Admin comes from a very short allow-list in server configuration a | Partial | auth.py, store.py | Allowlist and sessions, TOTP setup missing
60 | - Every permission check runs on the server against the stored role. | Partial | auth.py, store.py | Allowlist and sessions, TOTP setup missing
61 | - Faculty are attached to sections and see analytics only for their  | Wrong | store.py | Section assignment gap
63 | Further rules. TAs, faculty and admins can upload previous-year pape | Partial | main.py | No complete materials workflow
69 | Frontend  | Partial | docker-compose.yml | Services declared, deployment wiring incomplete
70 | Backend  | Partial | docker-compose.yml | Services declared, deployment wiring incomplete
71 | Database  | Partial | docker-compose.yml | Services declared, deployment wiring incomplete
72 | Cache and queue  | Partial | docker-compose.yml | Services declared, deployment wiring incomplete
73 | Worker  | Partial | docker-compose.yml | Services declared, deployment wiring incomplete
74 | Object storage  | Partial | docker-compose.yml | Services declared, deployment wiring incomplete
75 | Proxy and deploy  | Partial | docker-compose.yml | Services declared, deployment wiring incomplete
76 | AI  | Partial | rag.py, main.py | No verified hosted inference or error tracking
77 | Observability  | Partial | rag.py, main.py | No verified hosted inference or error tracking
79 | Grading engines. One authoritative Python package (`engines`) grades | Partial | packages/step-trace | Baseline engine tests only
81 | Step-trace format. Every simulator and solver produces a step trace: | Partial | packages/step-trace | Baseline engine tests only
85 | - No paid services. Everything is self-hosted open source or has a p | Partial | infra/backup.sh | Capacity, fallback and restore unproven
86 | - One modest server. The whole stack MUST run from one Docker Compos | Partial | infra/backup.sh | Capacity, fallback and restore unproven
87 | - AI is never a hard dependency. Use a free-tier hosted model with o | Partial | infra/backup.sh | Capacity, fallback and restore unproven
88 | - Heavy jobs stay off the live server. Manim rendering runs on devel | Partial | infra/backup.sh | Capacity, fallback and restore unproven
89 | - Backups. A nightly database dump copied to a second location the c | Partial | infra/backup.sh | Capacity, fallback and restore unproven
93 | Use UUID keys, created/updated timestamps and soft deletes. All teac | Partial | models.py, migrations/, alembic/ | Logical schema does not establish durable reads or index coverage
97 | Identity  | Partial | models.py, migrations/, alembic/ | Logical schema does not establish durable reads or index coverage
98 | Structure  | Partial | models.py, migrations/, alembic/ | Logical schema does not establish durable reads or index coverage
99 | Resources  | Partial | models.py, migrations/, alembic/ | Logical schema does not establish durable reads or index coverage
100 | Questions  | Partial | models.py, migrations/, alembic/ | Logical schema does not establish durable reads or index coverage
101 | Learning  | Partial | models.py, migrations/, alembic/ | Logical schema does not establish durable reads or index coverage
102 | Lab  | Partial | models.py, migrations/, alembic/ | Logical schema does not establish durable reads or index coverage
103 | Community  | Partial | models.py, migrations/, alembic/ | Logical schema does not establish durable reads or index coverage
104 | Tutor  | Partial | models.py, migrations/, alembic/ | Logical schema does not establish durable reads or index coverage
105 | Faculty  | Partial | models.py, migrations/, alembic/ | Logical schema does not establish durable reads or index coverage
107 | Index for hot paths: attempts by (user, topic, time), progress by us | Partial | models.py, migrations/, alembic/ | Logical schema does not establish durable reads or index coverage
113 | 1. The frontend uses Google Sign-In and sends the ID token to the ba | Partial | auth.py, store.py | Token and onboarding flow, roster atomicity gap
114 | 2. The backend MUST verify the signature, issuer, audience and expir | Partial | auth.py, store.py | Token and onboarding flow, roster atomicity gap
115 | 3. Upsert the user, apply the role from the allow-list, and create a | Partial | auth.py, store.py | Token and onboarding flow, roster atomicity gap
116 | 4. If the email is in the imported student roster, section, branch a | Partial | auth.py, store.py | Token and onboarding flow, roster atomicity gap
117 | 5. Admin sessions require TOTP. Deactivated users are rejected at ev | Wrong | main.py | Enrolment and erasure gaps
118 | 6. Users can sign out of all devices, export their data and delete t | Wrong | main.py | Enrolment and erasure gaps
122 | - Home: Continue where you left off, today’s review, announcements a | Partial | pages/OverviewPage.tsx, pages/TopicPage.tsx | No verified role home, status or page maps
123 | - Syllabus: five units with topics, hours and a mastery map that lig | Partial | pages/OverviewPage.tsx, pages/TopicPage.tsx | No verified role home, status or page maps
124 | - Topic page, a fixed rail with five steps: Learn (faculty video wit | Partial | pages/OverviewPage.tsx, pages/TopicPage.tsx | No verified role home, status or page maps
125 | - Search across topics, videos, questions and threads using Postgres | Missing | main.py | No unified search route
126 | - A short misconception card appears automatically when the engine d | Partial | content/seed/misconceptions.json | Automatic triggering unverified
130 | Question types: numeric and binary/hex answers (with normalisation o | Partial | practice.py | Incomplete types and structured grading
132 | Every checker returns a structured verdict: correct or not, partial  | Partial | practice.py | Incomplete types and structured grading
134 | Hint ladder: Level 1 concept nudge, Level 2 method, Level 3 partial  | Wrong | practice.py | Scheduling, ladder and exam defects
136 | Modes: normal practice, exam mode (timed, no hints, mistake review a | Wrong | practice.py | Scheduling, ladder and exam defects
138 | Mastery: a per-topic score from recent accuracy, weighted down for h | Wrong | practice.py | Scheduling, ladder and exam defects
140 | Escalation: after Level 3 and still wrong, show one button, Take thi | Wrong | practice.py | Scheduling, ladder and exam defects
144 | All simulators MUST support step forward, step backward (time travel | Wrong | practice.py | Scheduling, ladder and exam defects
146 | Module  | Partial | packages/engines-py | Arithmetic engines, UI acceptance pending
148 | Number tools  | Partial | packages/engines-py | Arithmetic engines, UI acceptance pending
149 | Multiplication  | Partial | packages/engines-py | Arithmetic engines, UI acceptance pending
150 | Division  | Partial | packages/engines-ts | Domain modules and tests, incomplete oracle and interaction checks
151 | IEEE 754  | Partial | packages/engines-ts | Domain modules and tests, incomplete oracle and interaction checks
152 | K-map  | Partial | packages/engines-ts | Domain modules and tests, incomplete oracle and interaction checks
153 | Quine–McCluskey  | Partial | packages/engines-ts | Domain modules and tests, incomplete oracle and interaction checks
154 | Adders  | Partial | packages/engines-ts | Domain modules and tests, incomplete oracle and interaction checks
155 | Combinational blocks  | Partial | packages/engines-ts | Domain modules and tests, incomplete oracle and interaction checks
156 | Latches and flip-flops  | Partial | packages/engines-ts | Domain modules and tests, incomplete oracle and interaction checks
157 | Registers  | Partial | packages/engines-ts | Domain modules and tests, incomplete oracle and interaction checks
158 | Counters  | Partial | packages/engines-ts | Domain modules and tests, incomplete oracle and interaction checks
159 | Sequential networks  | Partial | packages/engines-ts | Domain modules and tests, incomplete oracle and interaction checks
160 | Datapath and control  | Partial | packages/engines-ts | Domain modules and tests, incomplete oracle and interaction checks
161 | Memory  | Partial | packages/engines-ts | Domain modules and tests, incomplete oracle and interaction checks
167 | The RVCE lab manual defines 12 Part A experiments, each evaluated fo | Partial | lab.py, packages/engines-ts/ics.ts | Related simulators, no manual conformance evidence
171 | 1  | Partial | lab.py, packages/engines-ts/ics.ts | Related simulators, no manual conformance evidence
172 | 2  | Partial | lab.py, packages/engines-ts/ics.ts | Related simulators, no manual conformance evidence
173 | 3  | Partial | lab.py, packages/engines-ts/ics.ts | Related simulators, no manual conformance evidence
174 | 4  | Partial | lab.py, packages/engines-ts/ics.ts | Related simulators, no manual conformance evidence
175 | 5  | Partial | lab.py, packages/engines-ts/ics.ts | Related simulators, no manual conformance evidence
176 | 6  | Partial | lab.py, packages/engines-ts/ics.ts | Related simulators, no manual conformance evidence
177 | 7  | Partial | lab.py, packages/engines-ts/ics.ts | Related simulators, no manual conformance evidence
178 | 8–10  | Partial | lab.py, packages/engines-ts/ics.ts | Related simulators, no manual conformance evidence
179 | 11  | Partial | lab.py, packages/engines-ts/ics.ts | Related simulators, no manual conformance evidence
180 | 12  | Partial | lab.py, packages/engines-ts/ics.ts | Related simulators, no manual conformance evidence
182 | Virtual IC bench. A breadboard-style canvas with DIP chips, Vcc and  | Partial | lab.py, packages/engines-ts/ics.ts | Related simulators, no manual conformance evidence
184 | Wiring checker. Applies every input combination automatically, compa | Missing | main.py | No verified exhaustive wiring service
186 | Pre-lab passport (the manual requires students to arrive with the ci | Partial | lab.py | Prelab routes, grading and viva coverage pending
188 | Viva practice: question banks tagged by the rubric heads (circuit da | Partial | lab.py | Prelab routes, grading and viva coverage pending
192 | - Configurable ISA profile, stored as data. Profile A (lab manual):  | Partial | content/seed/isa-profiles.json, packages/engines-py/cpu.py | Await official fixture
193 | - Spec: 4-bit data, 16-bit instructions, R0–R7, Harvard architecture | Partial | content/seed/isa-profiles.json, packages/engines-py/cpu.py | Await official fixture
194 | - The simulator works at assembly level. Students write programs, st | Partial | content/seed/isa-profiles.json, packages/engines-py/cpu.py | Await official fixture
195 | - Conformance check: the student runs a reference test program on th | Missing | main.py | CPU check absent
196 | - ARM playground (teaching subset): MOV, MVN, ADD, SUB, AND, ORR, EO | Partial | packages/engines-ts/cpu.ts | ARM conformance unverified
200 | - Retrieval: pgvector search over faculty-supplied caption files (SR | Partial | tutor_postgres.py | No verified approved ingestion
201 | - Context sent to the model: the question, the student’s attempt, th | Partial | tutor_postgres.py | No verified approved ingestion
202 | - Rules: MUST NOT reveal a final answer before the hint ladder allow | Wrong | main.py | Trusts supplied hint level
203 | - Load control: per-student limits (a provisional default of 10 a da | Partial | tutor.py, ratelimit.py | Feedback route present, distributed limits and notice need tests
204 | - Feedback: thumbs up/down with an optional reason on every reply. B | Partial | tutor.py, ratelimit.py | Feedback route present, distributed limits and notice need tests
205 | - Every reply carries the AI notice (section 7.6). | Partial | tutor.py, ratelimit.py | Feedback route present, distributed limits and notice need tests
209 | A focused Q&A area, not a chat room. | Partial | doubts.py, services/doubts.ts | Collection, reactions, privacy and moderation gaps
211 | - Structured post form: topic (prefilled), what I tried, where exact | Partial | doubts.py, services/doubts.ts | Collection, reactions, privacy and moderation gaps
212 | - Duplicate detection: as the title is typed, show similar answered  | Partial | doubts.py, services/doubts.ts | Collection, reactions, privacy and moderation gaps
213 | - Staying on topic: a short, friendly Thread etiquette note pinned a | Partial | doubts.py, services/doubts.ts | Collection, reactions, privacy and moderation gaps
214 | - Reactions: 👍 Helpful, 💡 Clear explanation, 🔍 Needs more detail, | Partial | doubts.py, services/doubts.ts | Collection, reactions, privacy and moderation gaps
215 | - Quality: the asker can mark one answer This solved it. TAs and fac | Partial | doubts.py, services/doubts.ts | Collection, reactions, privacy and moderation gaps
216 | - Reputation: helpful reactions earn points shown as a small badge.  | Partial | doubts.py, services/doubts.ts | Collection, reactions, privacy and moderation gaps
217 | - Anonymous asking: other students see “Anonymous junior”. The stude | Partial | doubts.py, services/doubts.ts | Collection, reactions, privacy and moderation gaps
218 | - Safety: server-side sanitisation using an allow-list Markdown subs | Partial | doubts.py, services/doubts.ts | Collection, reactions, privacy and moderation gaps
219 | - Notifications: in-app first, optional email digest. Users can foll | Partial | doubts.py, services/doubts.ts | Collection, reactions, privacy and moderation gaps
223 | A separate route tree and layout from the student app. All access is | Partial | pages/faculty/, main.py | Routes exist, approval and durability pending
225 | - Dashboard: unanswered doubts sorted by urgency, weakest topics thi | Partial | pages/faculty/, main.py | Routes exist, approval and durability pending
226 | - YouTube auto-sync: faculty add a channel or playlist once. A worke | Partial | pages/faculty/, main.py | Routes exist, approval and durability pending
227 | - Drafts, publish and history: nothing reaches students until publis | Partial | pages/faculty/, main.py | Routes exist, approval and durability pending
228 | - Question bank editor: all question types, answer-key preview using | Partial | pages/faculty/, main.py | Routes exist, approval and durability pending
229 | - Assignments and quizzes: per section, with release and due dates,  | Partial | pages/faculty/, main.py | Routes exist, approval and durability pending
230 | - Lab management: experiment definitions, viva bank, pre-lab readine | Partial | pages/faculty/, main.py | Routes exist, approval and durability pending
231 | - Class insights (the flagship screen): weakest topics by accuracy a | Wrong | main.py | Scope enforcement incomplete
232 | - CO attainment report: scores per course outcome (CO1–CO5) computed | Wrong | main.py | Scope enforcement incomplete
236 | Allow-list management (with CSV import) for faculty and TAs, student | Partial | pages/faculty/AdminConsolePage.tsx | Admin bootstrap blocked
240 | Soft daily streak (no shaming), mastery badges, a Lab notebook of co | Partial | apps/web/public/sw.js | Offline lesson coverage unverified
244 | Manim produces polished pre-rendered videos, so it is a content pipe | Partial | explainers/ | Template lifecycle and deployment isolation unverified
246 | - Use it for topics where a fixed animation clearly beats text: Boot | Partial | explainers/ | Template lifecycle and deployment isolation unverified
247 | - Scenes are hand-written, reviewed templates that read the step-tra | Partial | explainers/ | Template lifecycle and deployment isolation unverified
248 | - State machine: draft → reviewed → published. A faculty member or T | Partial | explainers/ | Template lifecycle and deployment isolation unverified
249 | - LLM-written Manim code MUST NEVER execute on production servers. A | Partial | explainers/ | Template lifecycle and deployment isolation unverified
250 | - Scenes use the product’s fonts and colours. If scene code or narra | Partial | explainers/ | Template lifecycle and deployment isolation unverified
256 | The reference is the structure of mainstream Indian ed-tech apps suc | Partial | styles/ | Visual and theme checks pending
260 | - Colour: warm off-white background, ink-navy text, one primary acce | Partial | styles/ | Visual and theme checks pending
261 | - Shape: 6–8 px radii, borders preferred over drop shadows, a 4/8 px | Partial | styles/ | Visual and theme checks pending
262 | - Type: a characterful heading face (for example Bricolage Grotesque | Partial | styles/ | Visual and theme checks pending
263 | - Themes: light and dark via the system setting plus a manual toggle | Partial | styles/ | Visual and theme checks pending
264 | - Illustration: gates, flip-flops, ICs and waveforms are custom SVG  | Partial | styles/ | Visual and theme checks pending
268 | - Student app: one slim top bar (logo, global search, notifications, | Partial | App.tsx, pages/ | Shell exists, role and navigation gaps
269 | - Login: a single card, one line saying it is for RVCE students and  | Partial | App.tsx, pages/ | Shell exists, role and navigation gaps
270 | - Faculty portal: the same shell with its own navigation (Dashboard, | Partial | App.tsx, pages/ | Shell exists, role and navigation gaps
271 | - Admin console: dense, table-first, plain. | Partial | App.tsx, pages/ | Shell exists, role and navigation gaps
275 | Progress ring per unit, mastery map, hint ladder shown as stacked un | Partial | App.tsx, pages/ | Shell exists, role and navigation gaps
279 | Write real, specific copy (“Stuck on K-maps? You’re in good company. | Partial | App.tsx, pages/ | Shell exists, role and navigation gaps
283 | - One shared component. Text: “AI-generated · can make mistakes · pl | Partial | pages/TopicPage.tsx | Provenance and all notice placements unverified
284 | - Small (about 12 px), muted colour, placed directly below the AI co | Partial | pages/TopicPage.tsx | Provenance and all notice placements unverified
285 | - It appears only when the content’s ai\_generated flag is true. Nev | Partial | pages/TopicPage.tsx | Provenance and all notice placements unverified
289 | Mobile-first (design at about 360 px). Simulators work with touch. E | Partial | components/syllabus/SyllabusMap.tsx | Runtime checks pending
293 | Performance and scale (target 1,000 concurrent users). | Missing | infra/k6-load-test.js | No target measurements
295 | - Non-AI API calls: p95 under 400 ms. Pages interactive in under 3 s | Missing | infra/k6-load-test.js | No target measurements
296 | - Run at least two stateless API containers behind the proxy, use Pg | Missing | infra/k6-load-test.js | No target measurements
297 | - The AI tutor is the slow, costly part: it runs through the queue w | Missing | infra/k6-load-test.js | No target measurements
298 | - Load test with k6 and put the numbers in the project report. Scena | Missing | infra/k6-load-test.js | No target measurements
300 | Reliability. Daily automated backups to offsite storage, with a rest | Partial | infra/Caddyfile, infra/backup.sh, store.py | Restore, privacy and deployed controls pending
302 | Security. Follow the OWASP top ten. Strict CSP, server-side sanitisa | Partial | infra/Caddyfile, infra/backup.sh, store.py | Restore, privacy and deployed controls pending
304 | Privacy (India’s DPDP Act). Show a short consent notice at first log | Partial | infra/Caddyfile, infra/backup.sh, store.py | Restore, privacy and deployed controls pending
306 | Language. English for version 1, with all UI strings kept in one pla | Partial | infra/Caddyfile, infra/backup.sh, store.py | Restore, privacy and deployed controls pending
310 | Monorepo layout. | Done | git ls-files | Directory layout only
314 | apps/web  | Done | git ls-files | Directory layout only
315 | apps/api  | Done | git ls-files | Directory layout only
316 | packages/engines-py  | Done | git ls-files | Directory layout only
317 | packages/engines-ts  | Done | git ls-files | Directory layout only
318 | packages/step-trace  | Done | git ls-files | Directory layout only
319 | content/seed  | Done | git ls-files | Directory layout only
320 | explainers  | Done | git ls-files | Directory layout only
321 | infra  | Done | git ls-files | Directory layout only
322 | docs  | Done | git ls-files | Directory layout only
324 | Conventions. TypeScript strict mode, ESLint and Prettier. Python wit | Partial | .github/workflows/checks.yml | Incomplete quality enforcement
328 | The plan fits an eight-week window for three students working with C | Partial | README.md, docs/PILOT_PLAN.md | Phase artifacts exist, exits unproven
332 | 0 Foundations  | Partial | README.md, docs/PILOT_PLAN.md | Phase artifacts exist, exits unproven
333 | 1 Core platform  | Partial | README.md, docs/PILOT_PLAN.md | Phase artifacts exist, exits unproven
334 | 2 Practice and simulators  | Partial | README.md, docs/PILOT_PLAN.md | Phase artifacts exist, exits unproven
335 | 3 Community, tutor, lab  | Partial | README.md, docs/PILOT_PLAN.md | Phase artifacts exist, exits unproven
336 | 4 Insights and hardening  | Partial | README.md, docs/PILOT_PLAN.md | Phase artifacts exist, exits unproven
338 | Priority tiers. | Partial | README.md, docs/PILOT_PLAN.md | Phase artifacts exist, exits unproven
340 | - Must: auth and roles, syllabus and video sync, practice engine and | Partial | README.md, docs/PILOT_PLAN.md | Phase artifacts exist, exits unproven
341 | - Should: IC bench for experiments 1–7, CPU stepper, cache simulator | Partial | README.md, docs/PILOT_PLAN.md | Phase artifacts exist, exits unproven
342 | - Could: ARM playground, FSM state-table reduction tool, Manim video | Partial | README.md, docs/PILOT_PLAN.md | Phase artifacts exist, exits unproven
344 | If time runs short, cut in this order: ARM playground, offline mode, | Partial | README.md, docs/PILOT_PLAN.md | Phase artifacts exist, exits unproven
348 | - Engine tests: every solver and checker has shared JSON vectors tha | Partial | apps/api/test_auth.py, packages/engines-py | Coverage gaps
349 | - Security tests: a non-college token is rejected. A valid email wit | Partial | apps/api/test_auth.py, packages/engines-py | Coverage gaps
350 | - End-to-end demo script (also the acceptance test): a student gets  | Missing | .github/workflows/checks.yml | Demo absent
351 | - Quality gates: axe accessibility checks, Lighthouse mobile scores, | Wrong | .github/workflows/checks.yml | axe failure ignored
352 | - Pilot: 30–50 real juniors. Measure usage, accuracy improvement and | Partial | docs/PILOT_PLAN.md | No acceptance results verified
353 | - Definition of done for any feature: spec met, tests written, empty | Partial | docs/PILOT_PLAN.md | No acceptance results verified
357 | 1. Read sections 1 and 2 before writing code. Do not invent syllabus | Partial | docs/agent-brief.md, .env.example | Process checks incomplete, dependency ranges and authority gaps
358 | 2. Build vertical slices behind feature flags and commit in small st | Partial | docs/agent-brief.md, .env.example | Process checks incomplete, dependency ranges and authority gaps
359 | 3. The server is authoritative for roles, grading and moderation. Ne | Partial | docs/agent-brief.md, .env.example | Process checks incomplete, dependency ranges and authority gaps
360 | 4. No lorem ipsum or placeholder images. Use realistic seeded conten | Partial | docs/agent-brief.md, .env.example | Process checks incomplete, dependency ranges and authority gaps
361 | 5. Never copy text or images from the lab manual or textbooks. Redra | Partial | docs/agent-brief.md, .env.example | Process checks incomplete, dependency ranges and authority gaps
362 | 6. Add dependencies sparingly, pin exact versions and avoid anything | Partial | docs/agent-brief.md, .env.example | Process checks incomplete, dependency ranges and authority gaps
363 | 7. Write tests alongside each feature, and write the engines first. | Partial | docs/agent-brief.md, .env.example | Process checks incomplete, dependency ranges and authority gaps
364 | 8. Use the design tokens. Do not ship the default look of a componen | Partial | docs/agent-brief.md, .env.example | Process checks incomplete, dependency ranges and authority gaps
365 | 9. Every AI-generated surface uses the shared AI notice component, a | Partial | docs/agent-brief.md, .env.example | Process checks incomplete, dependency ranges and authority gaps
366 | 10. Never commit secrets. Provide `.env.example` only. | Partial | docs/agent-brief.md, .env.example | Process checks incomplete, dependency ranges and authority gaps
367 | 11. If something is ambiguous, ask using section 14 and record the d | Partial | docs/agent-brief.md, .env.example | Process checks incomplete, dependency ranges and authority gaps
368 | 12. Out of scope: a full Logisim-compatible editor, a full ARM or x8 | Partial | docs/agent-brief.md, .env.example | Process checks incomplete, dependency ranges and authority gaps
372 | Codex builds the importers and editors. The team supplies the conten | Partial | content/seed | Unreviewed bank and missing faculty inputs
374 | - Topic list with stable IDs for all five units (roughly 40 topics)  | Partial | content/seed | Unreviewed bank and missing faculty inputs
375 | - A first batch of about 150 original questions across the flagship  | Partial | content/seed | Unreviewed bank and missing faculty inputs
376 | - Misconception cards, starting with: Mealy versus Moore output timi | Partial | content/seed | Unreviewed bank and missing faculty inputs
377 | - Viva banks and pre-lab checklists for each of the 12 experiments,  | Partial | content/seed | Unreviewed bank and missing faculty inputs
378 | - ISA profile files, the Thread etiquette copy, onboarding and conse | Partial | content/seed | Unreviewed bank and missing faculty inputs
382 | Items marked Decided are settled. Answer the rest before or during P | Partial | docs/team-inputs.md, docs/decisions.md | Decisions recorded, operational answers pending
384 | 1. Hosting. Decided: zero budget, hosted from the project lead’s rvc | Partial | docs/team-inputs.md, docs/decisions.md | Decisions recorded, operational answers pending
385 | 2. Google OAuth. Decided: a free Google Cloud project under the proj | Partial | docs/team-inputs.md, docs/decisions.md | Decisions recorded, operational answers pending
386 | 3. Faculty and TA emails. Decided: everyone uses @rvce.edu.in. The f | Partial | docs/team-inputs.md, docs/decisions.md | Decisions recorded, operational answers pending
387 | 4. Student roster. Decided: the student roster will be imported. Sti | Partial | docs/team-inputs.md, docs/decisions.md | Decisions recorded, operational answers pending
388 | 5. AI provider. Decided: no budget, so free-tier hosted models (for  | Partial | docs/team-inputs.md, docs/decisions.md | Decisions recorded, operational answers pending
389 | 6. Official CPU instruction set. Profile A (6 instructions), Profile | Partial | docs/team-inputs.md, docs/decisions.md | Decisions recorded, operational answers pending
390 | 7. Anonymous asking. Decided: students choose named or anonymous, an | Partial | docs/team-inputs.md, docs/decisions.md | Decisions recorded, operational answers pending
391 | 8. Transcripts. Decided: there are no lecture transcripts today. Fac | Partial | docs/team-inputs.md, docs/decisions.md | Decisions recorded, operational answers pending
392 | 9. Permissions. Decided: the lab manual and open-source repositories | Partial | docs/team-inputs.md, docs/decisions.md | Decisions recorded, operational answers pending
393 | 10. Student data visibility. Decided: faculty see named analytics fo | Partial | docs/team-inputs.md, docs/decisions.md | Decisions recorded, operational answers pending
394 | 11. EL tracker. Decided: yes, as a tracker only (batches, phase mile | Partial | docs/team-inputs.md, docs/decisions.md | Decisions recorded, operational answers pending
395 | 12. Previous-year papers. Decided: TAs, faculty or admins upload the | Partial | docs/team-inputs.md, docs/decisions.md | Decisions recorded, operational answers pending
397 | Assumptions until answered: zero-budget infrastructure, free-tier AI | Partial | docs/team-inputs.md, docs/decisions.md | Decisions recorded, operational answers pending

## Independent infrastructure probe

Ubuntu on WSL, private Unix sockets, temporary in-memory filesystem. PostgreSQL 16.2 applied apps/api/migrations/001 through 003 with ON_ERROR_STOP, yielding 26 public tables. One synthetic sections row survived pg_ctl restart and pg_dump -Fc / pg_restore into a new database. Redis 7.0.15 returned the probe value after SHUTDOWN SAVE and restart. Both services stopped. This checks engine persistence only. No claim for application restart, Alembic compatibility, off-host backups or system recovery.

The inventory has 80 distinct client combinations and 84 distinct server combinations. GET /content/seed/isa-profiles.json is a static asset request requiring a build check. POST /api/practice/check/cpu and GET /api/doubts/threads are missing. The announcements, assignments, projects, videos, pilot metrics, AI review, notebook, prelab, notification read and tutor feedback calls have route matches. No evidence for separate faculty-prefixed assignment or announcement calls.
