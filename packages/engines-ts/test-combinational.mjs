import assert from 'node:assert/strict';
import { combinationalTrace, checkCombinational } from './combinational.ts';
import { assertTrace } from './trace.ts';
import { runVectors } from './vectorcheck.mjs';

// ---------------------------------------------------------------------------
// Shared vectors
// ---------------------------------------------------------------------------

const count = runVectors('combinational', (i) => combinationalTrace(i.circuit, i.inputs));

// ---------------------------------------------------------------------------
// Comparator: all 256 pairs of 4-bit inputs
// ---------------------------------------------------------------------------

let pairs = 0;
for (let aInt = 0; aInt < 16; aInt += 1) {
  for (let bInt = 0; bInt < 16; bInt += 1) {
    const aBits = aInt.toString(2).padStart(4, '0');
    const bBits = bInt.toString(2).padStart(4, '0');
    const trace = combinationalTrace('comparator_4', { A: aBits, B: bBits });
    assertTrace(trace);
    const final = trace.steps.at(-1).state;
    assert.equal(final.EQ, aInt === bInt ? '1' : '0', `EQ ${aBits} ${bBits}`);
    assert.equal(final.GT, aInt > bInt ? '1' : '0', `GT ${aBits} ${bBits}`);
    assert.equal(final.LT, aInt < bInt ? '1' : '0', `LT ${aBits} ${bBits}`);
    pairs += 1;
  }
}

// Step count: 1 setup + n bits + 1 result
for (const [circuit, n] of [['comparator_1', 1], ['comparator_2', 2], ['comparator_4', 4]]) {
  const zeros = '0'.repeat(n);
  const trace = combinationalTrace(circuit, { A: zeros, B: zeros });
  assert.equal(trace.steps.length, n + 2, `step count for ${circuit}`);
}

// Step 0 must have empty changed
{
  const trace = combinationalTrace('comparator_4', { A: '1010', B: '0110' });
  assert.deepEqual(trace.steps[0].changed, []);
}

// ---------------------------------------------------------------------------
// Decoders: all addresses
// ---------------------------------------------------------------------------

for (let addrInt = 0; addrInt < 4; addrInt += 1) {
  const addr = addrInt.toString(2).padStart(2, '0');
  const trace = combinationalTrace('decoder_2_4', { address: addr });
  assertTrace(trace);
  const final = trace.steps.at(-1).state;
  const outputs = final.outputs;
  assert.equal(outputs.length, 4, `decoder 2:4 output length addr=${addr}`);
  assert.equal(outputs.split('').filter(c => c === '1').length, 1, `decoder 2:4 exactly one high`);
  assert.equal(outputs[3 - addrInt], '1', `decoder 2:4 addr=${addr}`);
}

for (let addrInt = 0; addrInt < 8; addrInt += 1) {
  const addr = addrInt.toString(2).padStart(3, '0');
  const trace = combinationalTrace('decoder_3_8', { address: addr });
  assertTrace(trace);
  const final = trace.steps.at(-1).state;
  const outputs = final.outputs;
  assert.equal(outputs.length, 8, `decoder 3:8 output length addr=${addr}`);
  assert.equal(outputs.split('').filter(c => c === '1').length, 1, `decoder 3:8 exactly one high`);
  assert.equal(outputs[7 - addrInt], '1', `decoder 3:8 addr=${addr}`);
}

// ---------------------------------------------------------------------------
// Priority encoders: all inputs
// ---------------------------------------------------------------------------

for (let inpInt = 0; inpInt < 16; inpInt += 1) {
  const inp = inpInt.toString(2).padStart(4, '0');
  const trace = combinationalTrace('encoder_4_2', { inputs: inp });
  assertTrace(trace);
  const final = trace.steps.at(-1).state;
  if (inpInt === 0) {
    assert.equal(final.valid, '0', `encoder 4:2 valid when all zero`);
  } else {
    assert.equal(final.valid, '1', `encoder 4:2 valid inp=${inp}`);
    const highest = inpInt.toString(2).length - 1;
    assert.equal(final.encoded, highest.toString(2).padStart(2, '0'), `encoder 4:2 encoded inp=${inp}`);
  }
}

for (let inpInt = 0; inpInt < 256; inpInt += 1) {
  const inp = inpInt.toString(2).padStart(8, '0');
  const trace = combinationalTrace('encoder_8_3', { inputs: inp });
  assertTrace(trace);
  const final = trace.steps.at(-1).state;
  if (inpInt === 0) {
    assert.equal(final.valid, '0', `encoder 8:3 valid when all zero`);
  } else {
    assert.equal(final.valid, '1', `encoder 8:3 valid inp=${inp}`);
    const highest = inpInt.toString(2).length - 1;
    assert.equal(final.encoded, highest.toString(2).padStart(3, '0'), `encoder 8:3 encoded inp=${inp}`);
  }
}

// ---------------------------------------------------------------------------
// MUX function generator
// ---------------------------------------------------------------------------

const testMinterms = [
  [0, 1, 3, 5, 6],
  [],
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15],
  [0, 2, 4, 6, 8, 10, 12, 14],  // f = D'
  [1, 3, 5, 7, 9, 11, 13, 15],  // f = D
];
for (const minterms of testMinterms) {
  const trace = combinationalTrace('mux_function', { minterms, variables: 4 });
  assertTrace(trace);
  assert.equal(trace.steps.length, 10, 'mux step count');
  const final = trace.steps.at(-1).state;
  const dataInputs = final.data_inputs;
  assert.equal(dataInputs.length, 8, 'data_inputs length');
  const minset = new Set(minterms);
  for (let m = 0; m < 16; m += 1) {
    const sel = Math.floor(m / 2);
    const d = m % 2;
    const di = dataInputs[sel];
    let expectedF;
    if (di === '0') expectedF = 0;
    else if (di === '1') expectedF = 1;
    else if (di === 'D') expectedF = d;
    else if (di === "D'") expectedF = 1 - d;
    else assert.fail(`unexpected data_input ${di}`);
    const actualF = minset.has(m) ? 1 : 0;
    assert.equal(expectedF, actualF, `minterms=${JSON.stringify(minterms)}, m=${m}`);
  }
}

// Step 0 must have empty changed
{
  const trace = combinationalTrace('mux_function', { minterms: [0, 1, 3], variables: 4 });
  assert.deepEqual(trace.steps[0].changed, []);
}

// ---------------------------------------------------------------------------
// Input validation throws
// ---------------------------------------------------------------------------

const badCalls = [
  () => combinationalTrace('comparator_4', { A: '10', B: '0110' }),
  () => combinationalTrace('comparator_4', { A: '10x0', B: '0110' }),
  () => combinationalTrace('decoder_2_4', { address: '100' }),
  () => combinationalTrace('encoder_4_2', { inputs: '01010' }),
  () => combinationalTrace('mux_function', { minterms: [0, 16], variables: 4 }),
  () => combinationalTrace('mux_function', { minterms: [0, 1], variables: 3 }),
  () => combinationalTrace('magic_circuit', { A: '1' }),
];
for (const call of badCalls) assert.throws(call);

// ---------------------------------------------------------------------------
// Checker
// ---------------------------------------------------------------------------

// Comparator checker
{
  const spec = { circuit: 'comparator_4', inputs: { A: '1010', B: '0110' } };
  assert.ok(checkCombinational(spec, { EQ: '0', GT: '1', LT: '0' }).correct);
  assert.equal(checkCombinational(spec, { EQ: '0', GT: '0', LT: '1' }).error_category, 'wrong_output');
  assert.equal(checkCombinational(spec, { EQ: '0', GT: '1' }).error_category, 'invalid_format');
}

// Decoder checker — address '10' (decimal 2) → output line 2 → '0100'
{
  const spec = { circuit: 'decoder_2_4', inputs: { address: '10' } };
  assert.ok(checkCombinational(spec, { outputs: '0100' }).correct);
  assert.equal(checkCombinational(spec, { outputs: '0010' }).error_category, 'wrong_output');
  assert.equal(checkCombinational(spec, {}).error_category, 'invalid_format');
}

// Encoder checker
{
  const spec = { circuit: 'encoder_4_2', inputs: { inputs: '0101' } };
  assert.ok(checkCombinational(spec, { encoded: '10', valid: '1' }).correct);
  assert.equal(checkCombinational(spec, { encoded: '00', valid: '1' }).error_category, 'wrong_priority');
  assert.equal(checkCombinational(spec, { encoded: '10' }).error_category, 'invalid_format');
}

// MUX checker
{
  const spec = { circuit: 'mux_function', inputs: { minterms: [0, 1, 3, 5, 6], variables: 4 } };
  const trace = combinationalTrace('mux_function', spec.inputs);
  const correctDi = trace.steps.at(-1).state.data_inputs;
  assert.ok(checkCombinational(spec, { data_inputs: correctDi }).correct);
  const wrongDi = [...correctDi];
  wrongDi[0] = wrongDi[0] === '0' ? '1' : '0';
  assert.equal(checkCombinational(spec, { data_inputs: wrongDi }).error_category, 'wrong_mux_inputs');
  assert.equal(checkCombinational(spec, { data_inputs: correctDi.slice(0, 4) }).error_category, 'invalid_format');
  assert.equal(checkCombinational(spec, 'bad').error_category, 'invalid_format');
}

console.log(`combinational: ${count} vectors, ${pairs} 4-bit comparator pairs, 12 decoder cases, 272 encoder cases, ${testMinterms.length} MUX functions checked`);
