# Engine contract

Every teaching engine (shift registers, Booth multiplication, K-maps, cache, IC models and so on) follows this contract. It lets the stepper UI, timing diagrams, practice grading, tutor and animation templates all use the same data. `register` is the reference domain: copy its shape.

## 1. Domains and files

A **domain** is one engine area. Its id is lowercase letters and digits only, for example `register`, `multiply`, `ieee754`, `kmap`. The id must not match the name of a Python standard-library module (`numbers`, `trace`, `random`, `types` and so on), because `<domain>.py` would replace the standard module and break other imports. The guard test enforces this.

A domain adds these files and edits **nothing else**:

| File | Purpose |
| --- | --- |
| `packages/engines-py/<domain>.py` | Authoritative engine. The server uses this to grade. Standard library only. |
| `packages/engines-py/test_<domain>.py` | Python tests, loading the shared vectors. |
| `packages/engines-ts/<domain>.ts` | Browser twin for live feedback. Never trusted for grading. |
| `packages/engines-ts/test-<domain>.mjs` | TypeScript tests, loading the same vectors. |
| `packages/step-trace/<domain>-vectors.json` | Shared test vectors (section 4). |
| `packages/step-trace/<domain>-parity.json` | Calls for the parity test (section 5): `[{"fn": "multiply_trace", "args": [3, -2, "booth", 4]}]`, using the Python function names. Include valid calls, invalid calls that both languages must refuse, and right and wrong answers for the checker. |
| `apps/web/src/simulators/<domain>/index.tsx` | Simulator screen, with any other files in that folder. |

`packages/engines-py/test_contract.py` fails CI if a vectors file is missing any of the files above, or if a domain id collides with a standard-library module.

The shared files (`steptrace.py`, `trace.ts`, `schema.json`, `vectorcheck.py`, `vectorcheck.mjs`, `dump_traces.py`, `run-tests.mjs`, `test-parity.mjs`, `test_contract.py`, `simulators/shared/*`, `registry.ts`, `LabRoutes.tsx`, `main.tsx`) belong to the platform owner. Ask for changes instead of editing them. A domain never needs to touch them.

## 2. Functions

For a domain `<name>`:

| Python | TypeScript | Returns |
| --- | --- | --- |
| `<name>_trace(...)` | `<name>Trace(...)` | A step trace (section 3) |
| `check_<name>(spec, answer)` | `check<Name>(spec, answer)` | A verdict |

Rules for both:

- Pure and deterministic: no randomness, clock, network or global state.
- Validate every input. Bad input raises `ValueError` (Python) or throws `Error` (TypeScript) with a message a developer can act on.
- Answers passed to a checker are parsed strictly and the same way in both languages: whole numbers, integer-valued numbers and plain integer text are accepted, everything else is `invalid_format`.
- Python and TypeScript return identical JSON for identical input. Use the same key names (`snake_case`) in both.
- Python: standard library only, works on 3.12 and 3.13.
- TypeScript: Node runs these files directly by stripping types, so use plain TypeScript. No `enum`, `namespace` or parameter properties. Import types with `import type`. Do not import one engine file from another; share only the types in `trace.ts`.

**Verdict** (same keys as `grading.py`):

```
{ correct: bool, partial_credit: 0..1, first_wrong_position: int | null, error_category: string | null }
```

`error_category` is a lowercase `snake_case` name for the kind of mistake, such as `sign_extension_missing` or `carry_not_inverted`. List the categories in the module docstring. The practice system maps them to misconception cards.

## 3. Step trace

```
{
  "version": 1,
  "domain": "register",
  "steps": [
    { "index": 0, "label": "Clock 0", "state": {"Q": "1000"}, "changed": [], "explanation_key": "register.ring" },
    { "index": 1, "label": "Clock 1", "state": {"Q": "0100"}, "changed": ["Q"], "explanation_key": "register.ring" }
  ]
}
```

- `steps[i].index` equals `i`. Step 0 is the starting state and has `changed: []`.
- `state` is the **complete** state at that step, as plain JSON. Write fixed-width binary as a string of `0` and `1`, never as a number, so leading zeros survive.
- `changed` lists the top-level `state` keys that differ from the previous step, and only keys that exist in `state`.
- `label` is a short English name for the step, for example `Clock 3` or `Add multiplicand`.
- `explanation_key` is `domain.topic` or `domain.topic.detail`, lowercase with dots. Explanation prose lives in content, not in the engine.
- `note` is an optional one-line extra.

Validate with `validate_trace` (`steptrace.py`) in Python and `assertTrace` (`trace.ts`) in TypeScript. Every engine test must validate the traces it produces. The formal description is `packages/step-trace/schema.json`.

## 4. Test vectors

`<domain>-vectors.json` is a JSON array. Each case has exactly these keys:

```
{ "name": "...", "input": {...}, "expected": ..., "source": "..." }
```

`source` is required and says where `expected` came from. It must **not** be the engine under test. Acceptable sources:

- a worked example from a textbook (book, chapter and section or page)
- a page of the RVCE lab manual
- a named independent oracle, such as `python int multiplication`, `struct.pack for IEEE 754`, `brute force over the truth table`, `reference LRU cache model`

`expected` may contain:

- `final`: an object of state keys that must equal the last step's state exactly.
- `track`: `{ "keys": [explanation keys], "fields": [state keys], "rows": [[values], ...] }`. For the steps whose `explanation_key` is in `keys`, in order, the listed `fields` must equal `rows`. Use this to check a hand-worked table register by register.

Both the Python and TypeScript tests load the same file through the shared helpers `vectorcheck.py` and `vectorcheck.mjs`. `register-vectors.json` predates this format and is exempt.

Numeric and algorithmic engines must also have property tests against an oracle, for example: Booth and bit-pair results equal `a * b`, division equals `divmod`, IEEE 754 encoding equals `struct`, a minimised K-map or Quine-McCluskey result matches the original truth table on every input, and a cache model agrees with a simple reference implementation.

## 5. Running the checks

```
python -m unittest discover -s packages/engines-py
node packages/engines-ts/run-tests.mjs
npm run build --prefix apps/web
```

`test-parity.mjs` runs every `<domain>-parity.json` call through both the Python and the TypeScript engine and requires identical output, including step labels and verdicts. It needs Python (CI has it; locally it is skipped with a message if Python is not found).

Node 22.6 or newer is required for the TypeScript tests (CI uses 24).

## 6. Simulator screens

A simulator folder exports `simulator` from `index.tsx`:

```
export const simulator: SimulatorMeta = { id, title, unit, summary, experiments, component }
```

It is then listed at `/lab` and served at `/lab/<id>` with no shared file edited. Build the screen from `simulators/shared`: `useStepper` for position, play and speed, `StepBar` for the controls, `TimingDiagram` for waveforms, `RegisterRows` for registers (a row that changed is marked in words as well as colour), `StateTable` for the textbook-style table of every step, and `useTrace` to keep the last good run on screen while the learner types an invalid input. Write one sentence per `explanation_key` in an `explain.ts` next to the screen. See `simulators/register` for a complete example. Every simulator needs step forward and back, play, speed, reset, keyboard use, and text that says what changed at each step.
