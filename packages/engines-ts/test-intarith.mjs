import assert from 'node:assert/strict';
import { checkIntarith, radixTrace, signedAdd, signedArithTrace } from './intarith.ts';
import { assertTrace } from './trace.ts';
import { runVectors } from './vectorcheck.mjs';

const count = runVectors('intarith', (i) =>
  i.kind === 'signed_arith' ? signedArithTrace(i.a, i.b, i.op, i.width) : radixTrace(i.value, i.from_base, i.to_base));

for (let width = 2; width <= 5; width += 1) {
  const low = -(2 ** (width - 1));
  const high = 2 ** (width - 1) - 1;
  for (let a = low; a <= high; a += 1) {
    for (let b = low; b <= high; b += 1) {
      for (const op of ['add', 'sub']) {
        const trace = signedArithTrace(a, b, op, width);
        assertTrace(trace);
        const final = trace.steps.at(-1).state;
        const raw = op === 'add' ? a + b : a - b;
        assert.equal(final.overflow, !(raw >= low && raw <= high), `${a} ${op} ${b} (${width})`);
        assert.equal(final.sum, (((raw % 2 ** width) + 2 ** width) % 2 ** width).toString(2).padStart(width, '0'));
      }
    }
  }
}

const digits = '0123456789ABCDEF';
const reference = (n, base) => {
  let out = '';
  do {
    out = digits[n % base] + out;
    n = Math.floor(n / base);
  } while (n > 0);
  return out;
};
for (const from of [2, 8, 10, 16]) {
  for (const to of [2, 8, 10, 16]) {
    for (const n of [0, 1, 7, 10, 255, 256, 1000, 4095, 65535, 123456789]) {
      assert.equal(radixTrace(reference(n, from), from, to).steps.at(-1).state.result, reference(n, to));
    }
  }
}
assert.equal(radixTrace('ff', 16, 10).steps.at(-1).state.result, '255');

for (const call of [
  () => signedArithTrace(8, 0, 'add', 4), () => signedArithTrace(0, 0, 'mul', 4), () => signedArithTrace(0, 0, 'add', 1),
  () => radixTrace('12', 2, 10), () => radixTrace('', 10, 2), () => radixTrace('9', 10, 17), () => radixTrace('9'.repeat(30), 10, 2),
]) assert.throws(call);

const spec = { kind: 'signed_arith', a: 7, b: 1, op: 'add', width: 4 };
assert.ok(checkIntarith(spec, { bits: '1000', overflow: true }).correct);
assert.equal(checkIntarith(spec, { bits: '1000', overflow: false }).error_category, 'overflow_missed');
const wrong = checkIntarith(spec, { bits: '1010', overflow: true });
assert.deepEqual([wrong.error_category, wrong.first_wrong_position], ['wrong_bits', 2]);
assert.equal(checkIntarith({ ...spec, a: 1 }, { bits: '0010', overflow: true }).error_category, 'overflow_false_alarm');
assert.equal(checkIntarith(spec, { bits: '10', overflow: true }).error_category, 'invalid_format');
assert.equal(checkIntarith(spec, { bits: '1000' }).error_category, 'invalid_format');
const radix = { kind: 'radix', value: '25', from_base: 10, to_base: 2 };
assert.ok(checkIntarith(radix, '11001').correct);
assert.ok(checkIntarith(radix, '0011001').correct);
assert.equal(checkIntarith(radix, '10011').error_category, 'digits_reversed');
assert.equal(checkIntarith(radix, '11000').error_category, 'wrong_digits');
assert.equal(checkIntarith(radix, '12').error_category, 'invalid_format');
assert.throws(() => checkIntarith({ kind: 'other' }, '1'));
assert.deepEqual(signedAdd(7, 1), { bits: '1000', overflow: true });
console.log(`intarith: ${count} vectors, exhaustive signed arithmetic and radix checks passed`);
