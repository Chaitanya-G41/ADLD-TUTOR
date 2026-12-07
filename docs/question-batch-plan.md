# CS234AI Question Bank Coordination Plan (~150 Original Questions)

This plan tracks the first batch of ~150 original questions coordinated across Units 1–5 and CO1–CO5. All items must follow [content-format.md](./content-format.md) and pass `python apps/api/import_content.py` validation before publication.

## Authoring Rules

1. **Original wording only**: Use Givone, Hamacher, and the CS234AI lab manual for topic scope and difficulty calibration—never copy textbook exercises or diagrams verbatim.
2. **Required fields**:
   - `id`: `U[1-5]-[TOPIC]-[NNN]` (e.g. `U1-BOOTH-001`)
   - `topic`: Approved topic ID from [syllabus.json](../content/seed/syllabus.json)
   - `kind`: `binary`, `hex`, `numeric`, `choice`, or `trace` (truth-table & K-map UI questions serialize to deterministic `trace` / `choice` / `binary` specs)
   - `difficulty`: `1` (recall/single step), `2` (multi-step trace), `3` (synthesis/edge cases)
   - `co`: `CO1`–`CO5`
   - `hints`: **Four non-empty strings** from concept nudge (L1) → formula/rule (L2) → intermediate step (L3) → full worked solution (L4)
   - `ai_generated`: Set `true` for any AI-assisted draft; must be cleared after faculty verification before publishing.

## Target Distribution (150 Questions)

| Unit | CO | Target Count | Core Topics Covered | Priority Misconception Links |
| :--- | :--- | ---: | :--- | :--- |
| Unit 1: Arithmetic & simplification | CO1 | 35 | Signed arithmetic, Booth, restoring/non-restoring division, IEEE 754, K-map, QM | `booth-sign-extension`, `ieee754-bias-hidden-bit`, `kmap-wrap-around` |
| Unit 2: Combinational & sequential | CO2 | 35 | Ripple/CLA adders, 7483, comparators, decoders/7447, mux, latches, shift registers | `7483-inverted-carry`, `7447-active-low`, `floating-ttl-input` |
| Unit 3: Applications of flip-flops | CO3 | 30 | Ripple/sync counters, Mod-N, Ring/Johnson, self-correcting, state reduction | `johnson-unused-states` |
| Unit 4: Computer org & ISA | CO4 | 25 | Performance, memory ops, addressing modes, stacks, ARM/x86, pipelining | — |
| Unit 5: Processing, memory & I/O | CO5 | 25 | Fetch-decode-execute, control, RAM/ROM, cache mapping, interrupts/DMA | — |

## Workflow

1. Draft questions in `/faculty/questions` or in `team-inputs/questions/<unit>.json`.
2. Validate locally with:
   ```powershell
   python apps/api/import_content.py team-inputs/questions/u1.json
   ```
3. Faculty clears any `ai_generated` review flags and sets `status: "published"` before importing into `content/seed/questions.json`.
