import assert from 'node:assert/strict';
import { checkDivide, divideTrace } from './divide.ts';
import { assertTrace } from './trace.ts';
import { runVectors } from './vectorcheck.mjs';

const count = runVectors('divide', (i) => divideTrace(i.dividend, i.divisor, i.method, i.width));

let pairs = 0;
for (const [method, top] of [['restoring', 7], ['nonrestoring', 6]]) {
  for (let n = 2; n <= top; n += 1) {
    for (let a = 0; a < 2 ** n; a += 1) {
      for (let b = 1; b < 2 ** n; b += 1) {
        const trace = divideTrace(a, b, method, n);
        assertTrace(trace);
        const final = trace.steps.at(-1).state;
        assert.deepEqual([final.quotient, final.remainder], [Math.floor(a / b), a % b], `${method} ${n}: ${a} / ${b}`);
        pairs += 1;
      }
    }
  }
}
for (const call of [
  () => divideTrace(5, 0), () => divideTrace(16, 1, 'restoring', 4), () => divideTrace(-1, 1),
  () => divideTrace(1, 1, 'srt'), () => divideTrace(1, 1, 'restoring', 12),
]) assert.throws(call);

const spec = { dividend: 13, divisor: 6, width: 4, method: 'restoring' };
assert.ok(checkDivide(spec, { quotient: 2, remainder: 1 }).correct);
assert.ok(checkDivide(spec, { quotient: '2', remainder: ' 1' }).correct);
assert.equal(checkDivide(spec, { quotient: 2, remainder: 3 }).error_category, 'remainder_wrong');
assert.equal(checkDivide(spec, { quotient: 3, remainder: 1 }).error_category, 'quotient_wrong');
assert.equal(checkDivide(spec, { quotient: 3, remainder: 3 }).error_category, 'both_wrong');
assert.equal(checkDivide(spec, { quotient: 2 }).error_category, 'invalid_format');
console.log(`divide: ${count} vectors, ${pairs} operand pairs checked against integer division`);
