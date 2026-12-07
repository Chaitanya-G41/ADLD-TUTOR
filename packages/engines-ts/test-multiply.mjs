import assert from 'node:assert/strict';
import { checkMultiply, multiplyTrace } from './multiply.ts';
import { assertTrace } from './trace.ts';
import { runVectors } from './vectorcheck.mjs';

const count = runVectors('multiply', (i) => multiplyTrace(i.multiplicand, i.multiplier, i.method, i.width));

let pairs = 0;
for (const [method, widths] of [['unsigned', [2, 3, 4, 5, 6]], ['booth', [2, 3, 4, 5, 6]], ['bitpair', [2, 4, 6]]]) {
  for (const n of widths) {
    const values = [];
    const [low, high] = method === 'unsigned' ? [0, 2 ** n - 1] : [-(2 ** (n - 1)), 2 ** (n - 1) - 1];
    for (let v = low; v <= high; v += 1) values.push(v);
    for (const a of values) {
      for (const b of values) {
        const trace = multiplyTrace(a, b, method, n);
        assertTrace(trace);
        assert.equal(trace.steps.at(-1).state.product, a * b + 0, `${method} ${n}: ${a} x ${b}`);
        pairs += 1;
      }
    }
  }
}

const booth = multiplyTrace(5, -3, 'booth', 6).steps;
assert.equal(booth.filter((s) => s.explanation_key === 'multiply.shift').length, 6);
assert.equal(multiplyTrace(5, -3, 'bitpair', 6).steps.filter((s) => s.explanation_key === 'multiply.bitpair.partial').length, 3);

for (const call of [
  () => multiplyTrace(16, 1, 'unsigned', 4), () => multiplyTrace(-1, 1, 'unsigned', 4), () => multiplyTrace(8, 1, 'booth', 4),
  () => multiplyTrace(1, 1, 'bitpair', 5), () => multiplyTrace(1, 1, 'karatsuba', 4), () => multiplyTrace(1, 1, 'booth', 9),
  () => multiplyTrace(1.5, 1, 'booth', 4),
]) assert.throws(call);

const spec = { method: 'booth', multiplicand: 3, multiplier: -2, width: 4 };
assert.ok(checkMultiply(spec, -6).correct);
assert.ok(checkMultiply(spec, ' -6 ').correct);
assert.equal(checkMultiply(spec, 6).error_category, 'sign_error');
assert.equal(checkMultiply(spec, -12).error_category, 'shift_error');
assert.equal(checkMultiply(spec, -5).error_category, 'wrong_product');
assert.equal(checkMultiply(spec, 'six').error_category, 'invalid_format');
console.log(`multiply: ${count} vectors, ${pairs} operand pairs checked against integer multiplication`);
