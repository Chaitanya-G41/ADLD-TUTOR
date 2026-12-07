import assert from 'node:assert/strict';
import { addersTrace, checkAdders } from './adders.ts';
import { assertTrace } from './trace.ts';
import { runVectors } from './vectorcheck.mjs';

// --- Shared vectors ---
const count = runVectors('adders', (i) => addersTrace(i.A, i.B, i.cin ?? 0, i.adder));

// --- All 256 pairs against integer arithmetic ---
let pairs = 0;
for (const adder of ['rca', 'cla']) {
  for (let A = 0; A <= 15; A += 1) {
    for (let B = 0; B <= 15; B += 1) {
      for (const cin of [0, 1]) {
        const trace = addersTrace(A, B, cin, adder);
        assertTrace(trace);
        const last = trace.steps.at(-1).state;
        const expectedSum = (A + B + cin) % 16;
        const expectedCout = (A + B + cin) >> 4;
        assert.equal(parseInt(last.sum, 2), expectedSum, `${adder} sum ${A}+${B}+${cin}`);
        assert.equal(parseInt(last.cout, 10), expectedCout, `${adder} cout ${A}+${B}+${cin}`);
        pairs += 1;
      }
    }
  }
}

// --- Gate delays ---
assert.equal(addersTrace(0, 0, 0, 'rca').steps.at(-1).state.gate_delay, 9, 'RCA delay = 9');
assert.equal(addersTrace(0, 0, 0, 'cla').steps.at(-1).state.gate_delay, 4, 'CLA delay = 4');

// --- CLA GP values ---
{
  // A=10 (1010), B=6 (0110): G=[0,1,0,0], P=[0,0,1,1] (index 0 = LSB)
  const trace = addersTrace(10, 6, 0, 'cla');
  const gpStep = trace.steps.find((s) => s.explanation_key === 'adders.cla.gp');
  assert.deepEqual(gpStep.state.G, ['0', '1', '0', '0'], 'G for 10+6');
  assert.deepEqual(gpStep.state.P, ['0', '0', '1', '1'], 'P for 10+6');

  // A=5 (0101), B=3 (0011): G=[1,0,0,0], P=[0,1,1,0]
  const trace2 = addersTrace(5, 3, 0, 'cla');
  const gpStep2 = trace2.steps.find((s) => s.explanation_key === 'adders.cla.gp');
  assert.deepEqual(gpStep2.state.G, ['1', '0', '0', '0'], 'G for 5+3');
  assert.deepEqual(gpStep2.state.P, ['0', '1', '1', '0'], 'P for 5+3');
}

// --- Compare mode ---
{
  const trace = addersTrace(5, 3, 0, 'compare');
  assertTrace(trace);
  const last = trace.steps.at(-1).state;
  assert.equal(last.sum, '1000');
  assert.equal(last.cout, '0');
  assert.equal(last.rca_delay, 9);
  assert.equal(last.cla_delay, 4);
  assert.equal(last.speedup, '2.25x');
  const rcaBitSteps = trace.steps.filter((s) => s.explanation_key === 'adders.rca.bit');
  assert.equal(rcaBitSteps.length, 4);
  const claGpSteps = trace.steps.filter((s) => s.explanation_key === 'adders.cla.gp');
  assert.equal(claGpSteps.length, 1);
}

// --- Input validation ---
for (const call of [
  () => addersTrace(16, 1, 0, 'rca'),   // A too large
  () => addersTrace(-1, 1, 0, 'rca'),   // A negative
  () => addersTrace(1, 16, 0, 'rca'),   // B too large
  () => addersTrace(1, 1, 2, 'rca'),    // cin out of range
  () => addersTrace(1, 1, 0, 'wallace'), // unknown adder
  () => addersTrace(1.5, 1, 0, 'rca'),  // float A
]) {
  assert.throws(call);
}

// --- Checker ---
const spec = { A: 10, B: 6, cin: 0, adder: 'rca' };
assert.ok(checkAdders(spec, { sum: '0000', cout: '1' }).correct, 'correct sum+cout');
assert.equal(checkAdders(spec, { sum: '0001', cout: '1' }).error_category, 'wrong_sum');
assert.equal(checkAdders(spec, { sum: '0000', cout: '0' }).error_category, 'wrong_carry');
assert.equal(checkAdders(spec, { sum: '00000' }).error_category, 'invalid_format');

const specCla = { A: 10, B: 6, cin: 0, adder: 'cla' };
assert.ok(checkAdders(specCla, { G: ['0', '1', '0', '0'], P: ['0', '0', '1', '1'] }).correct, 'correct G+P');
assert.equal(checkAdders(specCla, { G: ['1', '1', '0', '0'] }).error_category, 'wrong_generate');
assert.equal(checkAdders(specCla, { P: ['1', '0', '1', '1'] }).error_category, 'wrong_propagate');

assert.ok(checkAdders(spec, { gate_delay: 9 }).correct, 'correct gate delay');
assert.equal(checkAdders(spec, { gate_delay: 4 }).error_category, 'wrong_delay');

assert.equal(checkAdders(spec, 'not an object').error_category, 'invalid_format');

console.log(`adders: ${count} vectors, ${pairs} operand pairs checked against integer arithmetic`);
