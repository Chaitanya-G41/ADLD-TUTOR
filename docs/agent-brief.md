# Brief for engine and simulator agents

Give this file to each agent, plus its own assignment below. Read `docs/engine-contract.md` first. It is the rulebook.

## Context

ADLD Tutor is a study site for RVCE course CS234AI, Applied Digital Logic Design and Computer Organization. Students step through circuits and algorithms, predict outputs, and get answers checked by deterministic engines. The AI tutor only explains; engines decide what is correct. Your job is one slice of those engines and their simulator screens.

Sources of truth, in order: the RVCE lab manual and syllabus (in `all_srcs/` locally, never committed), Givone *Digital Principles and Design* for Units I to III, and Hamacher *Computer Organization and Embedded Systems* for arithmetic beyond Givone and Units IV to V. Write original wording. Never copy textbook text, exercises or diagrams.

## Rules for every agent

1. Work only in your own files (contract section 1). If you need a shared file changed, stop and say what and why.
2. Build the engine first in Python, then the TypeScript twin, then the shared vectors, then the simulator screen.
3. Vectors come from textbooks, the lab manual or an independent oracle, never from your own code. Add property tests where the contract requires them.
4. Reuse `useStepper`, `StepBar` and `TimingDiagram`. Do not write your own stepper.
5. Every `explanation_key` you emit is listed in a comment block at the top of your module so content authors can write the text.
6. Keep the visual style of `simulators/register`: calm, readable, no decoration that does not carry information. Keyboard operable. Never use colour alone to show state.
7. Verify facts about real chips and circuits against the lab manual or datasheet. If you cannot verify something, say so in the pull request instead of guessing.
8. Finish with the three check commands from contract section 5 passing, and a short note listing what you could not verify.
9. One pull request per domain.

## Wave 1 assignments

| Agent | Domains (ids) | Done when |
| --- | --- | --- |
| 1: Arithmetic | `numbers` (radix conversion, signed add and subtract with overflow; move `signed_add` out of `engines.py` and leave a re-export), `multiply` (unsigned shift-add, signed, Booth radix-2, bit-pair radix-4, with the A, Q, Q-1 table per step), `divide` (restoring and non-restoring), `ieee754` (single-precision bit editor: sign, exponent, mantissa, zero, subnormal, infinity, NaN, rounding) | Oracles pass: multiplication equals `a * b`, division equals `divmod`, IEEE 754 equals `struct`. Each has a simulator screen. |
| 2: Logic | `kmap` (2 to 4 variables, don't-cares, SOP and POS, student-drawn groups checked for validity and minimality), `qm` (tabulation, prime implicant chart, essential implicants, don't-cares), `combinational` (comparator, decoder, priority encoder, mux as function generator), `adders` (ripple versus carry-lookahead with generate and propagate, delay comparison) | Minimised results match the full truth table on every input. Each has a simulator screen. |
| 3: Sequential | `flipflop` (SR, D, JK, T, master-slave, edge versus pulse triggering, timing), `register` (extend: universal register with hold, shift left, shift right, parallel load; SISO, SIPO, PISO, PIPO), `counters` (ripple versus synchronous, Mod-N, self-correcting with lock-out, 74192 behaviour), `fsm` (Mealy and Moore state tables, analysis, state-table reduction by implication table) | Counter sequences match the lab manual tables (for example the Mod-10 and the 4-6-7-3-1 designs in experiment 7). Each has a simulator screen. |
| 4: IC bench | `ics` (behavioural models of 7400, 7402, 7404, 7408, 7410, 7411, 7420, 7421, 7432, 7486, 7476, 7483, 74153, 74139, 7447, 74147, 74192 with real pin numbers and active-low conventions) and the `icbench` canvas (DIP chips on a breadboard-style canvas, Vcc and GND, switches, LEDs, mono-pulse and clock, common-anode seven-segment display, patch cables) | Every chip matches its datasheet or lab manual truth table. Unpowered chips do nothing; floating TTL inputs read as 1 and show a warning; the 7483 gives an inverted carry when subtracting; the 7447 lights a segment on 0. Redraw all pin diagrams as original SVG. |

Wave 2 (after wave 1 is merged): CPU stepper and assembler, cache and memory simulators, snapshot links, Debug-the-circuit, the IC bench wiring checker and pre-lab data, and the ARM playground. Briefs follow once wave 1 lands.
