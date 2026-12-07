import assert from 'node:assert/strict';
import { checkQm, evalCover, qmTrace } from './qm.ts';
import { assertTrace } from './trace.ts';
import { runVectors } from './vectorcheck.mjs';

// --- Shared vectors ---
const count = runVectors('qm', (i) => qmTrace(i.minterms, i.dontcares ?? [], i.variables));

// --- Property test: brute-force truth table ---
const propertyCases = [
  [[1, 3, 5, 7], [], 3],
  [[0, 1, 2, 5], [], 3],
  [[0, 1, 2, 5, 8, 9, 10], [], 4],
  [[2, 3, 7, 9, 11, 13], [1, 10, 15], 4],
  [[0, 2, 8], [4, 6, 10, 12, 14], 4],
  [[1, 2], [], 2],
  [[0, 1, 2, 3], [], 2],
  [[0], [], 2],
];
for (const [minterms, dontcares, variables] of propertyCases) {
  const trace = qmTrace(minterms, dontcares, variables);
  assertTrace(trace);
  const last = trace.steps.at(-1).state;
  const cover = last.cover;
  const mintermSet = new Set(minterms);
  const dontcareSet = new Set(dontcares);
  for (let v = 0; v < (1 << variables); v++) {
    const result = evalCover(cover, variables, v);
    if (mintermSet.has(v)) {
      assert.equal(result, 1, `minterms=${JSON.stringify(minterms)}: minterm ${v} should be 1`);
    } else if (!dontcareSet.has(v)) {
      assert.equal(result, 0, `minterms=${JSON.stringify(minterms)}: non-minterm ${v} should be 0`);
    }
  }
}

// --- Trace structure checks ---
const trace01 = qmTrace([0, 1, 2, 5], [], 3);
assertTrace(trace01);
assert.equal(trace01.steps[0].changed.length, 0, 'Step 0 changed must be empty');
assert.equal(trace01.steps[0].explanation_key, 'qm.setup');
for (const step of trace01.steps) {
  if (step.explanation_key === 'qm.combine') {
    assert.ok(step.changed.includes('result'), 'combine step must list result as changed');
    assert.ok('term_a' in step.state && 'term_b' in step.state);
  }
  if (step.explanation_key === 'qm.prime') {
    assert.ok(step.changed.includes('term'));
  }
  if (step.explanation_key === 'qm.chart') {
    assert.ok('prime_implicants' in step.state && 'minterms' in step.state);
  }
  if (step.explanation_key === 'qm.essential') {
    assert.ok('essential_minterm' in step.state);
  }
  if (step.explanation_key === 'qm.result') {
    assert.ok('expression' in step.state);
  }
}

// --- Tautology ---
const tautTrace = qmTrace([0, 1, 2, 3, 4, 5, 6, 7], [], 3);
assert.equal(tautTrace.steps.at(-1).state.expression, '1');

// --- Input validation ---
const invalidCalls = [
  () => qmTrace([0, 1], [], 1),
  () => qmTrace([0, 1], [], 7),
  () => qmTrace([0, 4], [], 2),
  () => qmTrace([1, 2, 3], [3, 4], 3),
  () => qmTrace([], [], 3),
  () => qmTrace([-1, 2], [], 3),
  () => qmTrace([1, 1], [], 3),
];
for (const call of invalidCalls) {
  assert.throws(call, `expected throw for: ${call.toString()}`);
}

// --- Checker ---
const spec = { minterms: [0, 1, 2, 5], dontcares: [], variables: 3 };
const refTrace = qmTrace([0, 1, 2, 5], [], 3);
const chartStep = refTrace.steps.find((s) => s.explanation_key === 'qm.chart');
const pis = chartStep.state.prime_implicants;
const essentialTerms = refTrace.steps
  .filter((s) => s.explanation_key === 'qm.essential')
  .map((s) => s.state.term);
const coverStep = refTrace.steps.find((s) => s.explanation_key === 'qm.cover');
const cover = coverStep.state.cover;

const correctAnswer = { prime_implicants: pis, essential: essentialTerms, cover };
assert.ok(checkQm(spec, correctAnswer).correct, 'correct answer should be accepted');
assert.strictEqual(checkQm(spec, correctAnswer).error_category, null);

const wrongPisAnswer = { prime_implicants: [['000', [0]], ['001', [1]]], essential: [], cover: [['000', [0]]] };
assert.equal(checkQm(spec, wrongPisAnswer).error_category, 'wrong_prime_implicants');

const wrongEssentialAnswer = { prime_implicants: pis, essential: [], cover };
assert.equal(checkQm(spec, wrongEssentialAnswer).error_category, 'wrong_essential_pis');

const incompleteCoverAnswer = { prime_implicants: pis, essential: essentialTerms, cover: [cover[0]] };
assert.equal(checkQm(spec, incompleteCoverAnswer).error_category, 'coverage_incomplete');

const notMinimalAnswer = { prime_implicants: pis, essential: essentialTerms, cover: pis };
assert.equal(checkQm(spec, notMinimalAnswer).error_category, 'not_minimal');

assert.equal(checkQm(spec, 'not an object').error_category, 'invalid_format');
assert.equal(checkQm(spec, null).error_category, 'invalid_format');
assert.equal(checkQm(spec, 42).error_category, 'invalid_format');

console.log(`qm: ${count} vectors, ${propertyCases.length} property cases, checker verified`);
