/**
 * Tests for the kmap domain TypeScript engine.
 */
import assert from 'node:assert/strict';
import { kmapTrace, checkKmap } from './kmap.ts';
import { assertTrace } from './trace.ts';
import { runVectors } from './vectorcheck.mjs';

// ---------------------------------------------------------------------------
// Shared vector tests
// ---------------------------------------------------------------------------

{
  const count = runVectors('kmap', (input) =>
    kmapTrace(input.minterms, input.dontcares, input.variables, input.form ?? 'sop')
  );
  assert.ok(count > 0, 'No kmap vectors found');
}

// ---------------------------------------------------------------------------
// Trace structure
// ---------------------------------------------------------------------------

{
  const trace = kmapTrace([0, 1, 3, 5, 7], [2], 3, 'sop');
  assertTrace(trace);
  assert.equal(trace.domain, 'kmap');
  assert.ok(trace.steps.length > 0, 'trace has no steps');
  assert.equal(trace.steps[0].explanation_key, 'kmap.setup');
  assert.deepEqual(trace.steps[0].changed, []);
  assert.equal(trace.steps.at(-1).explanation_key, 'kmap.result');
  assert.ok('expression' in trace.steps.at(-1).state, 'final step has no expression');
}

// ---------------------------------------------------------------------------
// Property test: expression evaluates to match minterms
// ---------------------------------------------------------------------------

function evalSop(expr, nVars, minterm) {
  if (expr === '1') return 1;
  if (expr === '0') return 0;
  const varNames = ['A', 'B', 'C', 'D'];
  const bits = minterm.toString(2).padStart(nVars, '0');
  const asgn = Object.fromEntries(varNames.slice(0, nVars).map((v, i) => [v, Number(bits[i])]));
  for (const term of expr.split(' + ')) {
    let v = 1;
    let i = 0;
    while (i < term.length) {
      const varName = term[i];
      if (i + 1 < term.length && term[i + 1] === "'") {
        v &= 1 - (asgn[varName] ?? 0);
        i += 2;
      } else {
        v &= asgn[varName] ?? 0;
        i += 1;
      }
    }
    if (v) return 1;
  }
  return 0;
}

for (const nVars of [2, 3, 4]) {
  for (const minterms of [[0, 1], [1, 2], Array.from({ length: 1 << nVars }, (_, i) => i), []]) {
    const trace = kmapTrace(minterms, [], nVars, 'sop');
    const expr = trace.steps.at(-1).state.expression;
    for (let m = 0; m < (1 << nVars); m++) {
      const expected = minterms.includes(m) ? 1 : 0;
      const got = evalSop(expr, nVars, m);
      assert.equal(got, expected, `${nVars}-var minterms=${JSON.stringify(minterms)} m=${m} expr="${expr}"`);
    }
  }
}

// ---------------------------------------------------------------------------
// Tautology and contradiction
// ---------------------------------------------------------------------------

{
  const taut = kmapTrace(Array.from({ length: 16 }, (_, i) => i), [], 4, 'sop');
  assertTrace(taut);
  assert.equal(taut.steps.at(-1).state.expression, '1');

  const contra = kmapTrace([], [], 4, 'sop');
  assertTrace(contra);
  assert.equal(contra.steps.at(-1).state.expression, '0');
}

// ---------------------------------------------------------------------------
// POS form
// ---------------------------------------------------------------------------

{
  const trace = kmapTrace([4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15], [], 4, 'pos');
  assertTrace(trace);
  assert.equal(trace.steps[0].state.form, 'pos');
  const expr = trace.steps.at(-1).state.expression;
  assert.ok(typeof expr === 'string' && expr.includes('('), `POS expression should have parens: ${expr}`);
}

// ---------------------------------------------------------------------------
// Input validation
// ---------------------------------------------------------------------------

assert.throws(() => kmapTrace([1, 2], [2, 3], 2, 'sop'), /overlap/);
assert.throws(() => kmapTrace([16], [], 4, 'sop'), /out of range/);
assert.throws(() => kmapTrace([0], [], 1, 'sop'), /variables/);
assert.throws(() => kmapTrace([0], [], 5, 'sop'), /variables/);
assert.throws(() => kmapTrace([0], [], 2, 'dnf'), /form/);

// ---------------------------------------------------------------------------
// Checker: group errors
// ---------------------------------------------------------------------------

{
  // group_not_power_of_two
  const r1 = checkKmap({ minterms: [0, 1, 2], dontcares: [], variables: 2, form: 'sop', groups: [[0, 1, 2]] }, null);
  assert.equal(r1.error_category, 'group_not_power_of_two');

  // group_not_rectangle: diagonal
  const r2 = checkKmap({ minterms: [0, 1, 2, 3], dontcares: [], variables: 2, form: 'sop', groups: [[0, 3]] }, null);
  assert.equal(r2.error_category, 'group_not_rectangle');

  // group_contains_zero: SOP group includes a 0 cell
  const r3 = checkKmap({ minterms: [0, 1], dontcares: [], variables: 2, form: 'sop', groups: [[0, 2]] }, null);
  assert.equal(r3.error_category, 'group_contains_zero');

  // group_contains_dc_only
  const r4 = checkKmap({ minterms: [0], dontcares: [1, 3], variables: 2, form: 'sop', groups: [[0], [1, 3]] }, null);
  assert.equal(r4.error_category, 'group_contains_dc_only');

  // coverage_incomplete
  const r5 = checkKmap({ minterms: [0, 1, 2], dontcares: [], variables: 2, form: 'sop', groups: [[0, 1]] }, null);
  assert.equal(r5.error_category, 'coverage_incomplete');

  // not_minimal
  const r6 = checkKmap({ minterms: [0, 1], dontcares: [], variables: 2, form: 'sop', groups: [[0], [1]] }, null);
  assert.equal(r6.error_category, 'not_minimal');

  // correct
  const r7 = checkKmap({ minterms: [0, 1], dontcares: [], variables: 2, form: 'sop', groups: [[0, 1]] }, null);
  assert.ok(r7.correct);
}

console.log('All kmap tests passed');
