# Question import format

Put a UTF-8 JSON array in `team-inputs/questions/`. Each question has:

| Field | Accepted value |
| --- | --- |
| id | Stable ID such as U2-REGISTER-001 |
| topic | Approved topic ID |
| stem | Original question text |
| kind | binary, hex, numeric, choice, trace |
| expected | String answer; string array for trace |
| difficulty | 1, 2 or 3 |
| co | CO1 through CO5 |
| hints | Four nonempty strings, from concept nudge to full solution |
| status | draft (default) or published |
| ai_generated | Boolean, default false |
| version | Positive integer, default 1 |

Validate with `python apps/api/import_content.py team-inputs/questions/questions.json`.
Validation does not publish. The seed file remains empty until reviewed content is supplied.
Current public API serves published question metadata only. Authenticated attempts and server-enforced hint unlocking are not yet implemented.
