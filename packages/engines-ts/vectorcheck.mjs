// Shared helper for the domain tests: runs packages/step-trace/<domain>-vectors.json.
// A case is {name, input, expected, source}; expected may hold `final` (exact keys of the last state)
// and `track` ({keys, fields, rows}: those fields of the steps with those explanation keys, in order).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { assertTrace } from './trace.ts';

const dir = new URL('../step-trace/', import.meta.url);

export function loadVectors(domain) {
  return JSON.parse(readFileSync(new URL(`${domain}-vectors.json`, dir), 'utf8'));
}

export function runVectors(domain, makeTrace) {
  const cases = loadVectors(domain);
  assert.ok(cases.length > 0, `${domain} vectors are empty`);
  for (const testCase of cases) {
    const trace = makeTrace(testCase.input);
    assertTrace(trace);
    const final = trace.steps.at(-1).state;
    for (const [key, value] of Object.entries(testCase.expected.final ?? {})) {
      assert.deepStrictEqual(final[key], value, `${testCase.name}: final ${key}`);
    }
    const track = testCase.expected.track;
    if (track) {
      const rows = trace.steps
        .filter((step) => track.keys.includes(step.explanation_key))
        .map((step) => track.fields.map((field) => step.state[field]));
      assert.deepStrictEqual(rows, track.rows, `${testCase.name}: tracked registers`);
    }
  }
  return cases.length;
}

/** Small seeded generator so random tests repeat exactly. */
export function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
