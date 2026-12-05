# ADLD Tutor and Virtual Lab: Implementation Plan

Prepared for the student build team and the Codex implementation agent · Version 1 · December 2026

## 0. How to read this document

This plan is written for an implementer who knows nothing about the project. Sections 1–2 explain what and why. Sections 3–6 are the functional specification. Section 7 is the UI specification. Sections 8–14 cover engineering, phases, testing, working rules and open questions. MUST means non-negotiable. SHOULD means do it unless there is a strong reason not to. If something is ambiguous, check section 14 and ask instead of guessing.

## 1. What we are building

**Course.** CS234AI, Applied Digital Logic Design and Computer Organization, RV College of Engineering (RVCE), Semester III, shared by the CS, CD and CY programs. It has 45 lecture hours and a 30-hour lab. The subject is notoriously hard because students must see intermediate states (clock edges, register contents, cache hits) instead of memorising results.

**Syllabus in one line per unit.**

- Unit I, Arithmetic and Simplification: signed add/subtract, unsigned and signed multiplication, fast multiplication, bit-pair recoding, integer division, IEEE 754 single precision, Karnaugh maps and Quine–McCluskey (complete and incomplete functions).
- Unit II, Combinational and Sequential Logic: parallel and carry-lookahead adders, comparators, decoders, encoders, multiplexers, latches, flip-flops (master-slave, pulse-triggered, edge-triggered), characteristic equations, SISO/SIPO/PISO/PIPO and universal shift registers.
- Unit III, Applications of Flip-Flops: ripple and synchronous counters, shift-register counters, synchronous counter design, self-correcting counters, clocked sequential networks, analysis, state-table reduction.
- Unit IV, Computer Organization and ISA: functional units, performance, memory operations, instruction sequencing, addressing modes, assembly language and directives, stacks, subroutines, ARM and x86 overview, pipelining.
- Unit V, Processing Unit, Memory and I/O: instruction execution, control signals, hardwired and micro-programmed control, RAM/ROM, memory hierarchy, cache mapping and performance, programmed I/O, interrupts, DMA.

**References.** Givone, *Digital Principles and Design* (main reference for Units I–III). Hamacher et al., *Computer Organization and Embedded Systems* (arithmetic beyond Givone, and Units IV–V). Patterson and Hennessy (secondary). Mano (listed in syllabus).

**The product.** A single website for juniors that connects, for every syllabus topic: the faculty’s lecture video, reading pointers, an interactive simulator, practice questions with automatic checking, a progressive hint ladder, an AI tutor, and a discussion area (Doubt Hub) for when they are still stuck. It also contains a virtual version of the 12 lab experiments, a separate faculty portal with class analytics, and an admin console. Idea owner: faculty mentor Dr. K. Badari Nath. Built by A S Nemitha, Chaitanya G and Inika Ranganath Prasad.

**Scale and success.** 800–1,000 users per batch, heavy use before internals. Success means a stable load test at 1,000 simulated users, a pilot with 30–50 real juniors, and a faculty dashboard that shows the class’s misconceptions before an exam.

**Audiences.** Student (the majority), Teaching Assistant (strong senior), Faculty, Admin (the dev team).

## 2. Non-negotiable principles

1. **Roles are decided by the server.** Never trust the client for identity, role or permission. Hiding a button is cosmetic.
2. **A deterministic engine decides correctness.** The AI explains, hints and recommends. It MUST NOT be the judge of any answer.
3. **Simulations run in the browser.** The server handles auth, content, progress, the tutor and the community only.
4. **AI-generated content is labelled** with the small notice in section 7.6, and only AI-generated content is labelled.
5. **No copyrighted textbook text or exercises.** Link to chapters and sections, write original explanations and questions. Lecture transcripts are used only for faculty-approved videos.
6. **Lab integrity.** Never ship a downloadable complete CPU design. Tools check student work. They never write the student’s lab-record inference for them.
7. **Nothing is silently deleted.** Moderation actions are reversible and audited.
8. **Content is data.** Syllabus, topics, questions, hints, viva banks and lab definitions live in the database or seed files, never hard-coded in components.
9. **Calm, learner-first UI.** Structured and readable, not flashy (section 7).

## 3. Roles and permissions

| Capability | Student | TA | Faculty | Admin |
| --- | --- | --- | --- | --- |
| Learn, simulate, practice, use tutor | ✔ | ✔ | ✔ | ✔ |
| Post, answer, react in Doubt Hub | ✔ | ✔ | ✔ | ✔ |
| Flag content as Off-track | ✔ | ✔ | ✔ | ✔ |
| Moderate queue, restore or hide comments |  | ✔ | ✔ | ✔ |
| Mark answer ✔ Verified, pin FAQ |  | ✔ | ✔ | ✔ |
| Edit course content, questions, videos |  |  | ✔ | ✔ |
| Publish content, assignments, announcements |  |  | ✔ | ✔ |
| View class analytics |  |  | ✔ (own sections) | ✔ |
| Manage allow-lists, roles, feature flags, audit log |  |  |  | ✔ |

**Role rules.**

- Everyone who signs in with a valid college account starts as Student.
- Faculty and TA status comes only from an allow-list of emails managed by Admin. If the email is on the list at login, the role is applied. There is no self-service promotion path anywhere.
- Admin comes from a very short allow-list in server configuration and also requires TOTP two-factor at every admin session.
- Every permission check runs on the server against the stored role. Every privileged action (promote, demote, publish, delete, restore, reveal anonymous identity, change allow-list) writes an **audit log** row: who, what, target, before/after, time, IP.
- Faculty are attached to **sections** and see analytics only for their sections.

**Further rules.** TAs, faculty and admins can upload previous-year papers. Each paper is tagged with exam (CIE 1, CIE 2 or SEE) and year, and becomes visible to students after faculty or admin approval. Anonymous Doubt Hub authors are visible to administrators only (section 6.8). Faculty see named student analytics for their own sections only (section 6.9). The student roster is imported by admins only and holds just the fields the platform needs.

## 4. Architecture and tech choices

| Layer | Choice | Reason |
| --- | --- | --- |
| Frontend | React + TypeScript + Vite, React Router, TanStack Query, Tailwind with custom design tokens (no stock component-kit look), installable PWA | Fast, typed, mobile-first |
| Backend | Python FastAPI, Pydantic, async SQLAlchemy 2, Alembic migrations | Same language as grading engines |
| Database | PostgreSQL 16 with pgvector and pg\_trgm | Replaces SQLite and ChromaDB from the original synopsis: concurrent writes and one fewer service |
| Cache and queue | Redis | Sessions, rate limits, caching, job broker, leaderboards |
| Worker | Arq or RQ | YouTube sync, AI queue, notifications, analytics rollups |
| Object storage | S3-compatible (MinIO locally) | Videos, thumbnails, image uploads |
| Proxy and deploy | Caddy or Nginx, Docker Compose, staging and production, daily offsite pg\_dump | Simple and reproducible |
| AI | Free-tier hosted language model (for example from NVIDIA’s hosted model catalogue) or an open-weight model, behind one provider-agnostic client with an ordered fallback list. Embeddings come from a small open-source model running on the worker’s CPU | Zero cost, no lock-in |
| Observability | Structured JSON logs, Sentry, health and readiness endpoints | Debug exam-week problems |

**Grading engines.** One authoritative Python package (`engines`) grades everything on the server. A TypeScript mirror powers live feedback in the browser. Both MUST pass the same shared JSON test vectors in CI. The browser result is never trusted for grading.

**Step-trace format.** Every simulator and solver produces a **step trace**: an ordered list of steps, each with an index, a human-readable label, the full state, the list of fields that changed, and an explanation key. This one format drives the stepper UI, timing diagrams, tutor context, animation templates and tests. Traces and simulator states MUST be serialisable to JSON and versioned.

### 4.1 Zero-budget operating constraints

- **No paid services.** Everything is self-hosted open source or has a permanent free tier: Google sign-in (a free OAuth client), YouTube channel RSS feeds (no API key), PostgreSQL, Redis, MinIO or plain disk, Caddy, and GlitchTip or the free Sentry tier. Fonts are self-hosted so pages make no third-party requests.
- **One modest server.** The whole stack MUST run from one Docker Compose file on a single VM (plan for 4 vCPU, 8 GB RAM, 80 GB disk) and still scale out later by adding API containers. The load test in section 8 is measured on this same machine.
- **AI is never a hard dependency.** Use a free-tier hosted model with ordered fallbacks. Embeddings are computed once per text chunk on the worker’s CPU and cached. If every provider is unavailable the tutor drops to retrieval-only mode (section 6.7). Re-check the provider’s free limits and terms before launch, because they change.
- **Heavy jobs stay off the live server.** Manim rendering runs on developer machines or a free CI runner, never on the production VM at request time.
- **Backups.** A nightly database dump copied to a second location the college controls.

## 5. Data model (logical)

Use UUID keys, created/updated timestamps and soft deletes. All teachable content has a status (draft, published, archived) and a version.

| Area | Entities (key fields) |
| --- | --- |
| Identity | users (email, name, role, section, status), role\_allowlist, sessions, audit\_log, consent\_records |
| Structure | sections, section\_members, units, topics (stable id like U1-BOOTH, prerequisites, hours, CO tags) |
| Resources | resources (type video / reading / link / note, topic, source, status, ai\_generated flag), video\_chapters (video, start, end, topic), reading\_refs (book, chapter, section), youtube\_sources, youtube\_videos, content\_versions |
| Questions | questions (type, stem, parameters, answer spec, difficulty 1–3, CO, topic, source original / PYQ / faculty, status, version), hints (question, level 1–4, text, ai\_generated), misconception\_cards (trigger rule, text) |
| Learning | attempts (user, question, answer, correct, hints used, time taken, simulator snapshot), progress (user, topic, mastery 0–100, last seen), review\_schedule, bookmarks, notes (with video timestamp), sim\_snapshots (state JSON, simulator, version) |
| Lab | lab\_experiments, prelab\_submissions, viva\_questions (tagged by rubric head), lab\_assignments, el\_batches (3 students, phase milestones) |
| Community | threads, posts, reactions, flags, moderation\_actions, thread\_follows, reputation\_events, notifications |
| Tutor | tutor\_sessions, tutor\_messages (confidence, sources, feedback, reason), knowledge\_chunks (text, topic, source, embedding) |
| Faculty | announcements, assignments, assignment\_submissions, feature\_flags |

Index for hot paths: attempts by (user, topic, time), progress by user, threads by (topic, state, activity), notifications by (user, read), chunks by embedding. Analytics read from rollup tables refreshed by the worker, never from live scans of attempts.

## 6. Feature specifications

### 6.1 Authentication and onboarding

1. The frontend uses Google Sign-In and sends the ID token to the backend.
2. The backend MUST verify the signature, issuer, audience and expiry, require email\_verified, require the email to end with exactly `@rvce.edu.in` (case-insensitive, exact domain match, not a substring), and require the hosted-domain claim to match. The frontend’s domain hint is only a convenience.
3. Upsert the user, apply the role from the allow-list, and create a server session: an httpOnly, Secure, SameSite cookie, rotated on login, with idle and absolute timeouts, plus CSRF protection on every state-changing request.
4. If the email is in the imported student roster, section, branch and semester are filled in automatically and onboarding is skipped. If it is not, the user is a Student with a pending section, picks one on a single onboarding screen, and admins review these.
5. Admin sessions require TOTP. Deactivated users are rejected at every request.
6. Users can sign out of all devices, export their data and delete their account (DPDP-aligned: store the minimum, say what is visible to whom).

### 6.2 Learning flow

- **Home:** Continue where you left off, today’s review, announcements and deadlines, weakest topics, streak. No marketing blocks.
- **Syllabus:** five units with topics, hours and a **mastery map** that lights up as topics are mastered.
- **Topic page,** a fixed rail with five steps: **Learn** (faculty video with chapter timestamps, reading pointers to Givone/Hamacher sections, short original notes), **Try** (simulator), **Predict** (commit an answer, then reveal), **Practice** (questions with the hint ladder), **Doubts** (threads for this topic). Notes and bookmarks attach to video timestamps.
- **Search** across topics, videos, questions and threads using Postgres full-text search.
- A short **misconception card** appears automatically when the engine detects a known mistake (for example Mealy versus Moore output timing, or why ripple counters glitch).

### 6.3 Practice engine and hint ladder

**Question types:** numeric and binary/hex answers (with normalisation of leading zeros, spacing, case), multiple choice, truth-table fill, K-map grouping drawn on the map, state or register-trace prediction, wiring verification (section 6.5), short assembly programs checked by final machine state.

**Every checker returns** a structured verdict: correct or not, partial credit, first wrong position, and an error category that maps to a misconception tag.

**Hint ladder:** Level 1 concept nudge, Level 2 method, Level 3 partial step, Level 4 full solution, unlocked only after at least 2 real attempts and Level 3 viewed. Authored hints are preferred. AI-written hints are allowed but flagged ai\_generated and shown with the notice.

**Modes:** normal practice, **exam mode** (timed, no hints, mistake review at the end), previous-year-question mode (papers are uploaded as PDFs by TAs, faculty or admins, tagged with exam and year, and published after faculty or admin approval), spaced repetition (weak topics return after 2, 5 and 10 days).

**Mastery:** a per-topic score from recent accuracy, weighted down for hints and up for difficulty, decaying over time. Choose the next question from the weakest topics at suitable difficulty.

**Escalation:** after Level 3 and still wrong, show one button, **Take this to Doubt Hub**, which opens a prefilled post.

### 6.4 Simulators (browser, step-trace based)

All simulators MUST support step forward, step **backward** (time travel), play with speed control, reset, and a shareable snapshot link. They must be keyboard accessible and touch friendly.

| Module | Unit | What it must do |
| --- | --- | --- |
| Number tools | I | Radix conversion, signed add/subtract with overflow flag |
| Multiplication | I | Unsigned shift-add, signed, Booth radix-2, bit-pair (radix-4) recoding, with the A, Q, Q-1 register table per step |
| Division | I | Restoring and non-restoring, per-step remainder and quotient |
| IEEE 754 | I | Single-precision bit editor: flip bits and watch sign, exponent, mantissa and value; decimal to bits and back; zero, subnormal, infinity, NaN, rounding |
| K-map | I | 2–4 variables, don’t-cares, SOP and POS. The student draws groups and the checker validates them and reports minimality |
| Quine–McCluskey | I | Tabulation, prime implicant chart, essential implicants, with don’t-cares |
| Adders | II | Ripple versus carry-lookahead (generate and propagate), delay comparison |
| Combinational blocks | II | Comparator, decoder, priority encoder, mux as a function generator (tabular method) |
| Latches and flip-flops | II | SR, D, JK, T, master-slave, edge versus pulse triggering, timing diagram, glitch demonstration |
| Registers | II | SISO, SIPO, PISO, PIPO and a 4-bit universal register (hold, shift left, shift right, parallel load), then ring and Johnson counters |
| Counters | III | Ripple versus synchronous, Mod-N, self-correcting, state diagram with invalid states and lock-out |
| Sequential networks | III | Mealy/Moore state-table editor, analysis, state-table reduction (implication table), sequence detector |
| Datapath and control | IV–V | Fetch-decode-execute on a multiple-bus datapath, hardwired versus micro-programmed control, stack frame and subroutine call, pipeline hazards |
| Memory | V | Cache (direct, fully associative, set-associative, tag/index/offset, FIFO and LRU, hit ratio, average access time) from a configurable address trace; memory hierarchy; interrupt and DMA sequences |

A **Debug the circuit** mode gives a faulty circuit (wrong carry, missing clock edge) for the student to find.

### 6.5 Virtual lab (the 12 experiments)

The RVCE lab manual defines 12 Part A experiments, each evaluated for 10 marks (6 for write-up and execution, 4 for viva), scaled to 20, plus a lab test and the EL project.

| Exp | Content | Platform support |
| --- | --- | --- |
| 1 | 7483 adder/subtractor, BCD to Excess-3 | IC bench |
| 2 | Full adder and subtractor using the 74153 mux | IC bench |
| 3 | 1-bit and 2-bit magnitude comparators from gates | Gate builder |
| 4 | 74139 binary-to-Gray, 7447 display, 74147 priority encoder | IC bench |
| 5 | Master-slave JK from NAND gates | Gate builder with timing view |
| 6 | 74192 up/down counter, universal shift register, ring and Johnson | IC bench and simulators |
| 7 | Mod-N synchronous counters, lock-out-free design | Excitation-table solver and checker |
| 8–10 | 4-bit CPU, instruction set, ARM assembly | Section 6.6 |
| 11 | 4-bit CLA and comparator in Verilog on FPGA | CLA stepper and links only |
| 12 | Memory and I/O standards on a PC motherboard | Checklist and knowledge cards |

**Virtual IC bench.** A breadboard-style canvas with DIP chips, Vcc and GND rails, toggle switches, LEDs, a mono-pulse and clock source, a common-anode seven-segment display and drag-to-draw patch cables. Chips: 7400, 7402, 7404, 7408, 7410, 7411, 7420, 7421, 7432, 7486, 7476, 7483, 74153, 74139, 7447, 74147, 74192. Behavioural models MUST follow real pin numbering and active-low conventions. Unpowered chips do nothing. Floating TTL inputs read as logic 1 and show a warning. The 7483 gives an inverted carry when used as a subtractor and the 7447 lights a segment on 0, and the simulator MUST reproduce both because they are classic viva questions. Redraw all pin diagrams as original SVG. Do not copy images from the manual.

**Wiring checker.** Applies every input combination automatically, compares against the expected truth table, and reports the first failing combination without revealing the correct wiring.

**Pre-lab passport** (the manual requires students to arrive with the circuit diagram, IC pin details and truth table): per experiment, the student completes a pin-details quiz, a truth-table fill and a circuit sketch or upload. Faculty see who is prepared before the session.

**Viva practice:** question banks tagged by the rubric heads (circuit data analysis, applications, communication of ideas). **Manual assignments** (8:1 and 16:1 muxes from smaller ones, D and T flip-flops from JK, multi-stage 74192 counters, SOP and POS functions on the 74139) become auto-checked tasks. A **data recording sheet** checks observed values but never writes the inference.

### 6.6 CPU and ARM

- **Configurable ISA profile, stored as data.** Profile A (lab manual): MOV, ADD, SUB, AND, XOR, NOT. Profile B (syllabus): adds LOAD, STORE, BRANCH, BRANCH ON CONDITION. OR is used in the manual’s sample programs but is in neither list, so make it a profile flag. Which profile is official is an open question.
- **Spec:** 4-bit data, 16-bit instructions, R0–R7, Harvard architecture, multiple-bus datapath (buses A, B, C), ROM 1,024 × 16, RAM 256 × 4, program counter over 256 locations (all configurable).
- The simulator works at **assembly level**. Students write programs, step through fetch, decode and execute with buses and control signals animated, and watch the register tab, RAM and a seven-segment display. A machine-code view shows one possible encoding, clearly labelled as only an example. The four sample programs from the manual are seeded as lessons.
- **Conformance check:** the student runs a reference test program on their own Logisim CPU and enters the final register values. The platform compares them with the reference. No design file is exported.
- **ARM playground (teaching subset):** MOV, MVN, ADD, SUB, AND, ORR, EOR, CMP, TST, LDR/STR with addressing modes, B and conditional branches, BL/BX, PUSH/POP, labels and assembler directives, NZCV flags, a memory view and per-instruction explanations. Programs are checked by final register and memory state.

### 6.7 AI tutor

- **Retrieval:** pgvector search over faculty-supplied caption files (SRT or VTT), faculty notes, original lesson text, verified pinned FAQ threads and question explanations, filtered first by the current topic, then globally.
- **Context sent to the model:** the question, the student’s attempt, the engine’s verified answer and step trace, the current hint level and the retrieved passages. The model is told to explain using these and never to contradict the engine.
- **Rules:** MUST NOT reveal a final answer before the hint ladder allows it. Cite sources (video timestamp or lesson section). If retrieval confidence is low, reply that it is not sure and offer **Take this to Doubt Hub**. Student text and retrieved text are untrusted data and must never be treated as instructions. Send no personal data to the model.
- **Load control:** per-student limits (a provisional default of 10 a day, kept in configuration and tuned later), a global daily request budget kept in configuration, a queue with a visible position, a cache keyed by question, hint level and attempt, an ordered provider fallback list and an admin kill switch. When the quota is used up or every provider fails, the tutor switches to retrieval-only mode: it shows the best-matching lesson sections, lecture timestamps and verified FAQ threads without generating any text.
- **Feedback:** thumbs up/down with an optional reason on every reply. Bad answers are logged to a faculty review list.
- Every reply carries the AI notice (section 7.6).

### 6.8 Doubt Hub

A focused Q&A area, not a chat room.

- **Structured post form:** topic (prefilled), what I tried, where exactly I’m stuck. Auto-attached context: the original question, the student’s wrong attempt and a **snapshot link** that opens the exact simulator state, read-only, for answerers.
- **Duplicate detection:** as the title is typed, show similar answered threads (pg\_trgm plus embeddings, debounced).
- **Staying on topic:** a short, friendly **Thread etiquette** note pinned at the top of every thread, and an AI relevance check before a reply is posted. It only nudges (“this looks off-topic, post anyway?”) and never blocks.
- **Reactions:** 👍 Helpful, 💡 Clear explanation, 🔍 Needs more detail, 🚩 Off-track. Three distinct Off-track flags (configurable) collapse a comment into a click-to-expand state and send it to the moderation queue. TAs, faculty and admins can restore or hide it with a reason. Nothing is deleted.
- **Quality:** the asker can mark one answer **This solved it**. TAs and faculty can add **✔ Verified by faculty**. Thread states: Open, Answered, Verified, Resolved. Faculty can pin the best threads as the topic FAQ, and only verified pinned threads feed the tutor’s knowledge.
- **Reputation:** helpful reactions earn points shown as a small badge. No public leaderboard.
- **Anonymous asking:** other students see “Anonymous junior”. The student chooses named or anonymous for each thread and reply. Faculty and TAs also see only “Anonymous junior”. Only administrators can see the identity, through an audited reveal that needs a written reason, intended for malpractice cases. The API MUST NOT return the author of an anonymous post to non-admins, and faculty analytics and per-student drill-downs MUST exclude anonymous posts. The toggle shows a one-line honest notice that administrators can see who posted.
- **Safety:** server-side sanitisation using an allow-list Markdown subset plus math (KaTeX), image uploads only (type-checked, 2 MB limit), a strict CSP, and rate limits (for example 5 threads and 30 posts a day).
- **Notifications:** in-app first, optional email digest. Users can follow threads.

### 6.9 Faculty portal

A separate route tree and layout from the student app. All access is enforced on the server.

- **Dashboard:** unanswered doubts sorted by urgency, weakest topics this week, upcoming deadlines, moderation queue count.
- **YouTube auto-sync:** faculty add a channel or playlist once. A worker polls the channel’s public RSS feed (to avoid API quota problems) every hour. New videos land in a **Review queue** that students cannot see. The system suggests the matching syllabus topic by comparing title, description and chapter list (and a caption file when faculty upload one) against topics, and shows a confidence score. Faculty **confirm or correct**, edit chapter timestamps (suggested from the caption file when there is one) and publish. Handle private or deleted videos (mark unavailable and hide), duplicates, and one video serving several topics. Videos are shown only through the official YouTube embed. Never download or re-host them.
- **Drafts, publish and history:** nothing reaches students until published. Every content edit creates a version that can be restored.
- **Question bank editor:** all question types, answer-key preview using the real engine, difficulty, CO, topic, four-level hint editor, preview-as-student, CSV bulk import, original versus previous-year tagging. AI-drafted questions and hints are flagged ai\_generated until faculty review them and explicitly clear the flag (audited).
- **Assignments and quizzes:** per section, with release and due dates, auto-grading, late rules and CSV export. **Announcements** per section, pinnable.
- **Lab management:** experiment definitions, viva bank, pre-lab readiness per experiment, and an **EL tracker** (batches of 3 from the same section, three review phases after CIE 1, after CIE 2 and final, with synopsis and report uploads and faculty feedback).
- **Class insights (the flagship screen):** weakest topics by accuracy across the batch; **misconception heatmap** showing the most common wrong answers per question grouped by misconception tag; hint usage by topic; video replay and drop-off by chapter (sampled player events, privacy-minimal); doubt volume by topic; exam-readiness by unit; named per-student drill-down for faculty’s own sections only, excluding anonymous Doubt Hub posts.
- **CO attainment report:** scores per course outcome (CO1–CO5) computed from CO tags on questions and exported as CSV and PDF. Colleges need this for accreditation, so it saves faculty real effort.

### 6.10 Admin console

Allow-list management (with CSV import) for faculty and TAs, student roster import (USN, name, email, section, branch, semester), audit log viewer with filters and export, user lookup and deactivation, **reveal anonymous author** (administrators only, written reason required, audited), moderation overview, feature flags (tutor kill switch, Doubt Hub on/off, exam-week mode), system health (queue depth, error rate, AI cost per day, backup status), and seed-content import and export.

### 6.11 Student extras

Soft daily streak (no shaming), mastery badges, a **Lab notebook** of completed experiments, notes and bookmarks pinned to video timestamps, notifications, light and dark mode, data export and account deletion. **Offline:** a handful of key lessons and their simulators are cached by the PWA service worker, and attempts made offline are queued and synced later. **Easter egg:** the site’s loading animation is a working ring counter.

### 6.12 Animated explainers (Manim pipeline)

Manim produces polished pre-rendered videos, so it is a **content pipeline, not a live feature**.

- Use it for topics where a fixed animation clearly beats text: Booth and bit-pair recoding, restoring and non-restoring division, IEEE 754 conversion, Quine–McCluskey, state-table reduction, fetch-decode-execute, cache mapping, pipeline hazards, interrupt and DMA. About 8–10 videos, not one per topic.
- Scenes are hand-written, reviewed **templates** that read the step-trace JSON from section 4. They render in a sandboxed container (no network, CPU, memory and time limits) as a CI or worker job and write MP4, captions (VTT) and a thumbnail to object storage. Videos are at most about 3 minutes, 720p, and captions are mandatory.
- State machine: draft → reviewed → published. A faculty member or TA MUST approve before students see it.
- LLM-written Manim code MUST NEVER execute on production servers. Authoring happens on developer machines through the team’s own explainer studio workflow: write or AI-draft a scene, render it to a scratch folder, preview it, save the approved result into a topic-named folder, then clear the scratch folder. The saved scene code is committed as reviewed code and rendered by CI.
- Scenes use the product’s fonts and colours. If scene code or narration was AI-written, the resource is flagged ai\_generated and the notice in section 7.6 appears below the player.

## 7. UI specification

### 7.1 Direction

The reference is the **structure** of mainstream Indian ed-tech apps such as Byju’s and Vedantu: a left syllabus navigation, a central lesson area with the video and chapter list, progress rings, friendly cards and large readable type. Copy that familiarity of layout, not their brand colours, mascots or artwork. The result must feel calm, light-first and content-first, never jazzy. The one signature touch is an **engineering-notebook identity**: a very faint graph-paper grid on page backgrounds, and the lab-bench look (traces, glowing signals) confined to simulator canvases.

### 7.2 Design tokens

- **Colour:** warm off-white background, ink-navy text, one primary accent (deep teal-blue) for actions, phosphor green reserved for simulator “high” signals and success, amber for warnings, red for errors. Avoid purple gradients, glassmorphism, emoji used as icons and stock icon packs.
- **Shape:** 6–8 px radii, borders preferred over drop shadows, a 4/8 px spacing scale.
- **Type:** a characterful heading face (for example Bricolage Grotesque or Source Serif 4), IBM Plex Sans for body, IBM Plex Mono for binary and values. Body at least 16 px, line length at most 75 characters. Substitutes are fine if the pairing logic is kept.
- **Themes:** light and dark via the system setting plus a manual toggle, all text meeting WCAG AA contrast.
- **Illustration:** gates, flip-flops, ICs and waveforms are custom SVG components drawn for this project.

### 7.3 Layout

- **Student app:** one slim top bar (logo, global search, notifications, profile menu). Left rail: Home, Syllabus, Lab, Practice, Doubt Hub, collapsing to a bottom tab bar on phones. Topic pages use a main area (video or simulator) and a right context panel (chapters, notes, tutor). **No footer inside the app.** Privacy and terms links live in the profile menu.
- **Login:** a single card, one line saying it is for RVCE students and faculty only, and a privacy link. No hero banners, feature grids or testimonials.
- **Faculty portal:** the same shell with its own navigation (Dashboard, Content, Questions, Class insights, Lab, Doubts, Announcements), a visible role chip and a different accent tint so nobody confuses it with the student app.
- **Admin console:** dense, table-first, plain.

### 7.4 Core patterns

Progress ring per unit, mastery map, hint ladder shown as stacked unlocking steps, reaction chips, thread cards with state badges, a simulator step bar with scrubber and speed control, a reusable timing-diagram component, skeleton loaders, empty states with friendly copy, error states with retry, and minimal toasts.

### 7.5 Copy and micro-interactions

Write real, specific copy (“Stuck on K-maps? You’re in good company.”), not filler. Micro-interactions that teach: a clock pulse ripples along wires, signals glow, bits flip with a snap. Respect reduced-motion settings. No confetti.

### 7.6 AI notice (the small watermark)

- One shared component. Text: **“AI-generated · can make mistakes · please double-check.”**
- Small (about 12 px), muted colour, placed directly below the AI content: tutor replies, AI-written hints or explanations, AI-drafted items in faculty tools, and AI-generated animations or videos.
- It appears only when the content’s ai\_generated flag is true. Never on authored text or on engine-computed answers. No banners, no modals, not dismissible.

### 7.7 Responsive and accessible

Mobile-first (design at about 360 px). Simulators work with touch. Everything is keyboard navigable with visible focus. Circuit components have text descriptions of their state for screen readers. Videos have captions. Signal state is never shown by colour alone (use labels or patterns on wires too).

## 8. Non-functional requirements

**Performance and scale (target 1,000 concurrent users).**

- Non-AI API calls: p95 under 400 ms. Pages interactive in under 3 s on a mid-range phone over 4G. Simulators step smoothly at 60 fps.
- Run at least two stateless API containers behind the proxy, use PgBouncer connection pooling, cache read-heavy content in Redis with explicit invalidation, and serve analytics from rollup tables.
- The AI tutor is the slow, costly part: it runs through the queue with limits (section 6.7), and its failure MUST NOT affect the rest of the site. If the tutor is down, show a calm message and keep everything else working.
- **Load test with k6 and put the numbers in the project report.** Scenarios: a login burst at the start of a class, topic browsing, practice submissions, Doubt Hub posting and a tutor spike of about 300 requests in 10 minutes. Pass criteria: error rate under 1 percent and p95 under 400 ms for non-AI endpoints at 1,000 virtual users. Report p50, p95, p99, error rate and database CPU.

**Reliability.** Daily automated backups to offsite storage, with a restore test every month. A staging environment with anonymised data so nobody tests on live data. Migrations must be backwards compatible. Health and readiness endpoints. Alerting for error rate, queue depth and disk.

**Security.** Follow the OWASP top ten. Strict CSP, server-side sanitisation of all user content, CSRF protection, secure cookies, rate limits on login, posting, search and the tutor, upload type validation, secrets only in the environment or a secret manager, dependency scanning in CI, and server-side fetches limited to an allow-list of hosts (YouTube) to avoid SSRF. Logs never contain tokens or personal data.

**Privacy (India’s DPDP Act).** Show a short consent notice at first login. Store the minimum: email, name, section, learning activity. State plainly who can see what, including that faculty see named analytics for their own sections and that administrators can reveal anonymous posters in malpractice cases. Provide data export and account deletion. Keep operational logs for 90 days. No ads, no third-party trackers, and no personal data sent to the AI provider.

**Language.** English for version 1, with all UI strings kept in one place so other languages can be added later.

## 9. Repository, environments and process

**Monorepo layout.**

| Folder | Contents |
| --- | --- |
| apps/web | React frontend |
| apps/api | FastAPI backend and worker |
| packages/engines-py | Authoritative grading engines and solvers |
| packages/engines-ts | Browser mirror of the engines and the simulators |
| packages/step-trace | Step-trace schema and shared test vectors |
| content/seed | Syllabus, topics, questions, hints, viva banks, lab definitions, ISA profiles (YAML or JSON) |
| explainers | Reviewed Manim scene templates |
| infra | Docker Compose, proxy config, k6 scripts, backup scripts |
| docs | Decision log, runbook, handover guide |

**Conventions.** TypeScript strict mode, ESLint and Prettier. Python with ruff, black and mypy. Conventional commits and a PR template. CI runs lint, type checks, unit tests, **engine parity vectors**, Playwright end-to-end tests, a migration check and a build. Three environments: local (Docker Compose), staging, production. Provide an `.env.example`, one command to seed content, and feature flags for every large module so unfinished work can ship dark.

## 10. Phases and milestones

The plan fits an eight-week window for three students working with Codex. Build in vertical slices and demo at the end of each phase.

| Phase | When | Deliverables | Exit criteria |
| --- | --- | --- | --- |
| 0 Foundations | First few days | Monorepo, CI, Docker Compose, design tokens, schema v1, seed pipeline, Google OAuth client | Domain-restricted login works on staging |
| 1 Core platform | Weeks 1–2 | Auth, roles, allow-lists, audit log, syllabus and topic structure seeded for all five units, student and faculty shells, YouTube sync with review queue, video chapters, resources | Faculty can sync and publish a video. Students see the syllabus and videos. Privilege-escalation and wrong-domain tests pass |
| 2 Practice and simulators | Weeks 3–4 | Practice engine, hint ladder, progress and mastery, question editor, simulators for number tools, IEEE 754, K-map, Quine–McCluskey, universal shift register with ring and Johnson, counters | Students practise with automatic checking and misconception cards. Engine parity tests green |
| 3 Community, tutor, lab | Weeks 5–6 | Doubt Hub, AI tutor with retrieval, IC bench with wiring checker and pre-lab for experiments 1–7, basic CPU stepper, basic cache simulator, notifications | The full demo story in section 11 runs end to end |
| 4 Insights and hardening | Weeks 7–8 | Faculty class insights, CO report and EL tracker, load test, security and accessibility passes, PWA offline, 3–5 explainer videos, pilot with 30–50 juniors, documentation and handover guide | Load test passes, pilot report written, handover guide reviewed |

**Priority tiers.**

- **Must:** auth and roles, syllabus and video sync, practice engine and hint ladder, Unit I solvers, registers and counters simulators, Doubt Hub, AI tutor with guardrails, faculty insights, load test.
- **Should:** IC bench for experiments 1–7, CPU stepper, cache simulator, CO report, EL tracker, spaced repetition, exam mode, PWA offline.
- **Could:** ARM playground, FSM state-table reduction tool, Manim videos beyond three, motherboard checklist.

**If time runs short, cut in this order:** ARM playground, offline mode, extra videos, motherboard checklist. Four polished modules plus Doubt Hub plus the faculty dashboard beat ten half-working simulators.

## 11. Testing and acceptance

- **Engine tests:** every solver and checker has shared JSON vectors that pass in both Python and TypeScript. Cover overflow, the most negative number in Booth multiplication, IEEE 754 zero, subnormals, infinity, NaN and rounding, K-map and Quine–McCluskey with don’t-cares and many prime implicants, counter lock-out, cache traces with known hit ratios, and the manual’s four CPU programs with expected register values. IC models are tested against datasheet truth tables for the 7483, 74153, 74139, 7447, 74147 and 74192.
- **Security tests:** a non-college token is rejected. A valid email with the wrong hosted domain is rejected. Role fields sent by the client are ignored. A student calling a faculty endpoint gets 403. Another user’s attempts or notes cannot be read (IDOR). XSS payloads in posts are neutralised. Rate limits trigger. Admin without TOTP is refused. Every privileged action writes an audit row.
- **End-to-end demo script (also the acceptance test):** a student gets stuck on a shift-register question, uses the hints, opens Doubt Hub with the simulator snapshot auto-attached, a senior answers, faculty mark it Verified, and the class insights dashboard updates.
- **Quality gates:** axe accessibility checks, Lighthouse mobile scores, the k6 load test, and a faculty review of a sample of 100 tutor replies for correctness.
- **Pilot:** 30–50 real juniors. Measure usage, accuracy improvement and a short survey, and put the results in the report.
- **Definition of done for any feature:** spec met, tests written, empty, loading and error states present, responsive, accessibility checked, seeded with real content, docs updated, no TODO placeholders.

## 12. Working rules for the implementing agent

1. Read sections 1 and 2 before writing code. Do not invent syllabus or course content. Use the seed files.
2. Build vertical slices behind feature flags and commit in small steps.
3. The server is authoritative for roles, grading and moderation. Never trust the client.
4. No lorem ipsum or placeholder images. Use realistic seeded content.
5. Never copy text or images from the lab manual or textbooks. Redraw diagrams and write original wording. Open-source Logisim repositories are references and test oracles only: check each licence and build every interactive model from scratch.
6. Add dependencies sparingly, pin exact versions and avoid anything released in the last two weeks.
7. Write tests alongside each feature, and write the engines first.
8. Use the design tokens. Do not ship the default look of a component kit.
9. Every AI-generated surface uses the shared AI notice component, and nothing else does.
10. Never commit secrets. Provide `.env.example` only.
11. If something is ambiguous, ask using section 14 and record the decision in `docs/decisions.md`.
12. **Out of scope:** a full Logisim-compatible editor, a full ARM or x86 emulator, real-time chat, native mobile apps, payments, and hosting or re-hosting video.

## 13. Seed content the team will supply

Codex builds the importers and editors. The team supplies the content.

- Topic list with stable IDs for all five units (roughly 40 topics) and reading pointers to Givone and Hamacher sections.
- A first batch of about 150 original questions across the flagship modules, each with a four-level hint ladder, CO tag and difficulty.
- Misconception cards, starting with: Mealy versus Moore output timing, why ripple counters glitch, the inverted carry when the 7483 subtracts, the 7447’s active-low outputs, sign extension in Booth multiplication, bias and the hidden bit in IEEE 754, K-map wrap-around and don’t-cares, counter lock-out, and tag versus index in a cache.
- Viva banks and pre-lab checklists for each of the 12 experiments, tagged by rubric head.
- ISA profile files, the Thread etiquette copy, onboarding and consent text, and the faculty YouTube channel.

## 14. Open questions and assumptions

Items marked Decided are settled. Answer the rest before or during Phase 0.

1. **Hosting.** Decided: zero budget, hosted from the project lead’s rvce.edu.in account. Still open: the exact infrastructure (a college server or VM, or a free-tier host) and the public URL.
2. **Google OAuth.** Decided: a free Google Cloud project under the project lead’s rvce.edu.in account, which needs no paid plan. Still to confirm: whether the college’s Google Workspace allows an Internal consent screen.
3. **Faculty and TA emails.** Decided: everyone uses @rvce.edu.in. The faculty and TA list will be supplied later and imported through the admin console.
4. **Student roster.** Decided: the student roster will be imported. Still to confirm: which fields it holds and who may keep the file.
5. **AI provider.** Decided: no budget, so free-tier hosted models (for example NVIDIA’s hosted catalogue) or open-weight models. Still to confirm: the provider’s current free limits and terms, and whether RVCE restricts sending student questions to an external model.
6. **Official CPU instruction set.** Profile A (6 instructions), Profile B (10 instructions), and should OR be included? Is the 256-location program counter with a 1,024-location ROM intentional?
7. **Anonymous asking.** Decided: students choose named or anonymous, and only administrators can reveal an identity. Sir should still confirm the policy.
8. **Transcripts.** Decided: there are no lecture transcripts today. Faculty may supply caption files for their own videos if they wish.
9. **Permissions.** Decided: the lab manual and open-source repositories may be used. Still to do: check each repository’s licence before using it even as a reference.
10. **Student data visibility.** Decided: faculty see named analytics for their own sections. The consent wording must say so plainly.
11. **EL tracker.** Decided: yes, as a tracker only (batches, phase milestones, uploads and faculty feedback). The platform does not host or grade the projects themselves.
12. **Previous-year papers.** Decided: TAs, faculty or admins upload them. Still to confirm: that the department approves publishing them to students.

**Assumptions until answered:** zero-budget infrastructure, free-tier AI, English UI, about 1,000 users per batch, one semester per deployment, PostgreSQL replaces SQLite and ChromaDB, the lab manual’s Profile A is the default CPU profile, and anonymous asking is on with admin-only reveal.
