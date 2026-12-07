import assert from 'node:assert/strict';
import { checkIeee754, ieee754DecodeTrace, ieee754EncodeTrace, normalizeBits, parseDecimal } from './ieee754.ts';
import { assertTrace } from './trace.ts';
import { runVectors, seeded } from './vectorcheck.mjs';

const count = runVectors('ieee754', (i) => (i.kind === 'encode' ? ieee754EncodeTrace(i.value) : ieee754DecodeTrace(i.bits)));

// Oracle: the platform's own float32 conversion (DataView), which rounds to nearest, ties to even.
const view = new DataView(new ArrayBuffer(4));
const hardwareHex = (x) => {
  view.setFloat32(0, x);
  return view.getUint32(0).toString(16).toUpperCase().padStart(8, '0');
};
const encodeHex = (text) => {
  const trace = ieee754EncodeTrace(text);
  assertTrace(trace);
  return trace.steps.at(-1).state.hex;
};

const random = seeded(2026);
let checked = 0;
for (let k = 0; k < 3000; k += 1) {
  const word = Math.floor(random() * 4294967296);
  view.setUint32(0, word);
  const value = view.getFloat32(0);
  if (Number.isNaN(value) || !Number.isFinite(value)) continue;
  const text = ieee754DecodeTrace(word.toString(16).padStart(8, '0')).steps.at(-1).state.value;
  assert.equal(Number(text), value, `decode ${word.toString(16)}`);
  assert.equal(encodeHex(text), word.toString(16).toUpperCase().padStart(8, '0'), `round trip ${text}`);
  checked += 1;
}

// Full-precision doubles (about 64 random bits). A generator with fewer bits makes doubles that sit exactly on a
// float32 halfway point, where rounding the double and rounding its shortest decimal text legitimately differ.
const draw = () => random() + random() / 4294967296;
for (let k = 0; k < 3000; k += 1) {
  const pick = Math.floor(random() * 4);
  const x = pick === 0 ? draw() * 2 - 1 : pick === 1 ? (draw() * 2 - 1) * 1e6 : pick === 2 ? (draw() * 2 - 1) * 1e-40 : (draw() * 2 - 1) * 3.4e38;
  assert.equal(encodeHex(String(x)), hardwareHex(x), String(x));
}

// Exact halfway points between neighbouring float32 values must round to even.
let ties = 0;
for (let k = 0; k < 1500; k += 1) {
  const exponentField = 60 + Math.floor(random() * 133); // values from about 2^-67 to 2^65: toFixed(100) is then an exact decimal expansion
  const word = (exponentField << 23) | Math.floor(random() * 0x7fffff);
  view.setUint32(0, word);
  const low = view.getFloat32(0);
  view.setUint32(0, word + 1);
  const high = view.getFloat32(0);
  const middle = (low + high) / 2;
  assert.equal(encodeHex(middle.toFixed(100)), hardwareHex(middle), middle.toFixed(100));
  ties += 1;
}

assert.equal(encodeHex('340282346638528859811704183484516925440'), '7F7FFFFF');
assert.equal(encodeHex('1e39'), '7F800000');
assert.equal(encodeHex('-1e39'), 'FF800000');
assert.equal(encodeHex('1e-50'), '00000000');
assert.equal(encodeHex('-1e-50'), '80000000');
assert.equal(encodeHex('  +5.75e0 '), '40B80000');
assert.equal(encodeHex('.5'), '3F000000');
assert.equal(ieee754EncodeTrace('16777217').steps.find((s) => s.explanation_key === 'ieee754.round').state.rounding, 'tie_down');

assert.equal(normalizeBits('0x42ED4000'), (0x42ed4000).toString(2).padStart(32, '0'));
assert.equal(normalizeBits('0100 0010 1110 1101 0100 0000 0000 0000'), (0x42ed4000).toString(2).padStart(32, '0'));
for (const bad of ['1010', 'zz', '0x123', '']) assert.throws(() => normalizeBits(bad));
for (const bad of ['abc', '1.2.3', '', '1e999', 'x'.repeat(300)]) assert.throws(() => parseDecimal(bad));

const enc = { kind: 'encode', value: '-118.625' };
assert.ok(checkIeee754(enc, '0xC2ED4000').correct);
assert.ok(checkIeee754(enc, '11000010111011010100000000000000').correct);
assert.equal(checkIeee754(enc, '42ED4000').error_category, 'sign_wrong');
assert.equal(checkIeee754(enc, 'C2ED4001').error_category, 'rounding_error');
assert.equal(checkIeee754(enc, 'C2ED5000').error_category, 'mantissa_wrong');
assert.equal(checkIeee754(enc, '82ED4000').error_category, 'bias_error');
assert.equal(checkIeee754(enc, 'C3ED4000').error_category, 'exponent_wrong');
assert.equal(checkIeee754(enc, 'hello').error_category, 'invalid_format');
const dec = { kind: 'decode', bits: 'C2ED4000' };
assert.ok(checkIeee754(dec, '-118.625').correct);
assert.ok(checkIeee754(dec, '-118.6250').correct);
assert.ok(!checkIeee754(dec, '118.625').correct);
assert.equal(checkIeee754(dec, 'abc').error_category, 'invalid_format');
assert.ok(checkIeee754({ kind: 'decode', bits: '7F800000' }, 'inf').correct);
assert.ok(checkIeee754({ kind: 'decode', bits: '7FC00000' }, 'NaN').correct);
assert.throws(() => checkIeee754({ kind: 'x' }, '1'));
console.log(`ieee754: ${count} vectors, ${checked} round trips and ${ties} halfway cases checked against float32 hardware rounding`);
