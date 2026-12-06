# Team inputs

Development can continue while these inputs are collected. Leave unknown fields blank; do not invent official content.

## First batch

1. Faculty YouTube channel or playlist URL, and which videos are approved for students.
2. Official syllabus and lab manual, including CPU instruction definitions and reference programs. Confirm Profile A or B, OR support, and PC/ROM sizes.
3. Google OAuth web client ID (public identifier), intended development origins, and whether RVCE allows Internal consent. Put secrets in local .env only, never in chat or Git.
4. Hosting choice: college VM, personal development machine initially, or another approved host. Supply a domain if available. Do not send server passwords.
5. Faculty/TA/admin email lists and their section assignments, supplied locally rather than committed. Admin enrollment needs a separate TOTP setup flow.

## Content batch

- Topic IDs and approved textbook chapter/section pointers.
- Original questions: topic, type, stem, answer specification, difficulty, CO tag and four hints. Start with 5–10 reviewed questions; the target is approximately 150.
- Twelve lab definitions, pre-lab checklists and viva questions with rubric tags.
- Faculty notes and optional approved captions. Do not provide copied textbook chapters.
- Department approval before publishing previous-year papers.

## Before launch

- Student roster field names and a synthetic sample first. Keep real student records outside Git.
- Faculty confirmation of anonymous-post policy and student consent wording.
- Whether external AI processing is permitted. Retrieval-only remains the default until confirmed; provider credentials belong in .env.
- A faculty reviewer and pilot group. Real load-test results, faculty review and pilot findings cannot be fabricated by implementation.
