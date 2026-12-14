import assert from 'node:assert/strict';
import { icsTrace, checkIcs } from './ics.ts';
import { assertTrace } from './trace.ts';
import { runVectors } from './vectorcheck.mjs';

// --- vector tests ---
const count = runVectors('ics', (i) => {
  const pins = {};
  for (const [k, v] of Object.entries(i.pin_inputs)) pins[Number(k)] = v;
  return icsTrace(i.chip_id, pins, i.powered !== false);
});

// Helper: get output value (string)
function out(chipId, pins, powered = true) {
  const t = icsTrace(chipId, pins, powered);
  assertTrace(t);
  return t.steps[1].state.outputs;
}

// 7400 NAND exhaustive for gate 1
for (const [a, b, y] of [[0,0,'1'],[0,1,'1'],[1,0,'1'],[1,1,'0']]) {
  assert.equal(out('7400', {1: a, 2: b})['3'], y, `7400 NAND ${a},${b}`);
}

// 7402 NOR
for (const [a, b, y] of [[0,0,'1'],[0,1,'0'],[1,0,'0'],[1,1,'0']]) {
  assert.equal(out('7402', {2: a, 3: b})['1'], y, `7402 NOR ${a},${b}`);
}

// 7404 inverter
assert.equal(out('7404', {1: 0})['2'], '1');
assert.equal(out('7404', {1: 1})['2'], '0');

// 7408 AND
for (const [a, b, y] of [[0,0,'0'],[0,1,'0'],[1,0,'0'],[1,1,'1']]) {
  assert.equal(out('7408', {1: a, 2: b})['3'], y, `7408 AND ${a},${b}`);
}

// 7432 OR
for (const [a, b, y] of [[0,0,'0'],[0,1,'1'],[1,0,'1'],[1,1,'1']]) {
  assert.equal(out('7432', {1: a, 2: b})['3'], y, `7432 OR ${a},${b}`);
}

// 7486 XOR
for (const [a, b, y] of [[0,0,'0'],[0,1,'1'],[1,0,'1'],[1,1,'0']]) {
  assert.equal(out('7486', {1: a, 2: b})['3'], y, `7486 XOR ${a},${b}`);
}

// 7483 property test: all 4-bit a+b
let pairs = 0;
for (let a = 0; a < 16; a++) {
  for (let b = 0; b < 16; b++) {
    const a1=(a>>0)&1, a2=(a>>1)&1, a3=(a>>2)&1, a4=(a>>3)&1;
    const b1=(b>>0)&1, b2=(b>>1)&1, b3=(b>>2)&1, b4=(b>>3)&1;
    const o = out('7483', {12: a1, 8: a2, 4: a3, 2: a4, 11: b1, 7: b2, 5: b3, 1: b4, 14: 0});
    const s = Number(o['13']) | (Number(o['10'])<<1) | (Number(o['3'])<<2) | (Number(o['16'])<<3);
    const c4 = Number(o['15']);
    const total = s | (c4 << 4);
    assert.equal(total, a + b, `7483: ${a}+${b}=${total}`);
    pairs++;
  }
}

// 74139 all 4 select combinations
for (let sel = 0; sel < 4; sel++) {
  const av = sel & 1, bv = (sel >> 1) & 1;
  const o = out('74139', {1: 0, 2: av, 3: bv});
  for (let i = 0; i < 4; i++) {
    const pin = String([4,5,6,7][i]);
    assert.equal(o[pin], i === sel ? '0' : '1', `74139 sel=${sel} pin ${pin}`);
  }
}

// 7447 BCD 0: a-f lit (output '0'), g off ('1')
{
  const o = out('7447', {7:0,1:0,2:0,6:0,3:1,4:1,5:1});
  for (const p of ['9','10','11','12','13','14']) assert.equal(o[p], '0', `7447 dig0 pin ${p}`);
  assert.equal(o['15'], '1');
}

// 74147 I9 active → code 9, active-low: ~A=0 ~B=1 ~C=1 ~D=0
{
  const o = out('74147', {1:1,2:1,3:1,4:1,5:1,6:0,12:1,13:1,14:1});
  assert.equal(o['11'], '0');  // ~A
  assert.equal(o['10'], '1');  // ~B
  assert.equal(o['8'],  '1');  // ~C
  assert.equal(o['7'],  '0');  // ~D
}

// 74192 carry on 9→0
{
  const o = out('74192', {15:1,1:0,10:0,9:1, 5:0,4:1,11:1,14:0});
  assert.equal(o['13'], '0');   // ~CARRY asserted
  assert.equal(o['3'],  '0');   // QA=0
}

// 74192 borrow on 0→9
{
  const o = out('74192', {15:0,1:0,10:0,9:0, 5:1,4:0,11:1,14:0});
  assert.equal(o['12'], '0');   // ~BORROW asserted
  assert.equal(o['3'],  '1');   // QA=1 (count=9: 1001)
  assert.equal(o['6'],  '1');   // QD=1
}

// 74192 clear → all Q=0
{
  const o = out('74192', {15:1,1:1,10:1,9:0, 5:1,4:1,11:1,14:1});
  for (const p of ['3','2','7','6']) assert.equal(o[p], '0');
}

// unpowered → empty outputs, correct explanation_key
{
  const t = icsTrace('7400', {1:1,2:1}, false);
  assertTrace(t);
  assert.deepEqual(t.steps[1].state.outputs, {});
  assert.equal(t.steps[0].explanation_key, 'ics.unpowered');
}

// floating input → warning, treated as 1, explanation key
{
  const t = icsTrace('7400', {1: 1}); // pin 2 floating → treated as 1 → NAND(1,1)=0
  assertTrace(t);
  assert.equal(t.steps[1].state.outputs['3'], '0');
  assert.ok(t.steps[1].state.warnings.some(w => String(w).includes('floating_input')));
  assert.equal(t.steps[1].explanation_key, 'ics.floating_input');
}

// input validation
assert.throws(() => icsTrace('7999', {1: 0}));
assert.throws(() => icsTrace('7400', 'bad'));

// checker
assert.ok(checkIcs({chip_id:'7400', pin_inputs:{1:1,2:1}, powered:true}, {'3':'0'}).correct);
assert.ok(!checkIcs({chip_id:'7400', pin_inputs:{1:1,2:1}, powered:true}, {'3':'1'}).correct);
assert.equal(checkIcs({chip_id:'7400', pin_inputs:{1:1,2:1}, powered:true}, {'3':'1'}).error_category, 'wrong_output');
assert.equal(checkIcs({chip_id:'7400', pin_inputs:{1:1,2:1}, powered:true}, {'99':'0'}).error_category, 'wrong_pin');
assert.equal(checkIcs({chip_id:'7400', pin_inputs:{1:1,2:1}, powered:true}, 'bad').error_category, 'invalid_format');

// 7447 lights segment on output 0 (active-low viva question)
assert.ok(checkIcs(
  {chip_id:'7447', pin_inputs:{7:0,1:0,2:0,6:0,3:1,4:1,5:1}, powered:true},
  {'9':'0'}
).correct);

console.log(`ics: ${count} vectors, ${pairs} 7483 adder pairs checked against integer addition`);
