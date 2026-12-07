import assert from 'node:assert/strict';
import { flipflopTrace, checkFlipflop } from './flipflop.ts';
import { assertTrace } from './trace.ts';
import { runVectors } from './vectorcheck.mjs';

// ---- Vector tests ----------------------------------------------------------
const count = runVectors('flipflop', (i) =>
  flipflopTrace(i.ff_type, i.inputs, i.trigger ?? 'posedge'),
);

// ---- SR flip-flop ----------------------------------------------------------
{
  const trace = flipflopTrace('sr', [{ S: 1, R: 0 }]);
  assertTrace(trace);
  assert.equal(trace.steps[1].state.Q, '1');
  assert.equal(trace.steps[1].state.Q_bar, '0');
  assert.equal(trace.steps[1].state.action, 'set');
}
{
  const trace = flipflopTrace('sr', [{ S: 1, R: 0 }, { S: 0, R: 1 }]);
  assertTrace(trace);
  assert.equal(trace.steps[2].state.Q, '0');
  assert.equal(trace.steps[2].state.action, 'reset');
}
{
  const trace = flipflopTrace('sr', [{ S: 0, R: 0 }]);
  assertTrace(trace);
  assert.equal(trace.steps[1].state.Q, '0');
  assert.equal(trace.steps[1].state.action, 'hold');
}
{
  const trace = flipflopTrace('sr', [{ S: 1, R: 1 }]);
  assertTrace(trace);
  assert.equal(trace.steps[1].state.Q, '_');
  assert.equal(trace.steps[1].state.action, 'invalid');
}

// ---- SR characteristic equation Q(t+1) = S + R'Q --------------------------
for (const qInit of [0, 1]) {
  for (const s of [0, 1]) {
    for (const r of [0, 1]) {
      if (s === 1 && r === 1) continue;
      const pre = qInit === 1 ? [{ S: 1, R: 0 }] : [{ S: 0, R: 1 }];
      const trace = flipflopTrace('sr', [...pre, { S: s, R: r }]);
      const qNext = trace.steps.at(-1).state.Q;
      const expected = String(s | ((1 - r) & qInit));
      assert.equal(qNext, expected, `SR(${s},${r},Q=${qInit}): expected ${expected}`);
    }
  }
}

// ---- D flip-flop -----------------------------------------------------------
{
  const trace = flipflopTrace('d', [{ D: 1 }, { D: 0 }, { D: 1 }, { D: 1 }, { D: 0 }]);
  assertTrace(trace);
  const qs = [1, 2, 3, 4, 5].map((i) => trace.steps[i].state.Q);
  assert.deepEqual(qs, ['1', '0', '1', '1', '0']);
}

// ---- JK flip-flop ----------------------------------------------------------
{
  const trace = flipflopTrace('jk', [{ J: 1, K: 1 }, { J: 1, K: 1 }, { J: 1, K: 1 }]);
  assertTrace(trace);
  assert.equal(trace.steps[1].state.Q, '1');
  assert.equal(trace.steps[1].state.action, 'toggle');
  assert.equal(trace.steps[2].state.Q, '0');
  assert.equal(trace.steps[3].state.Q, '1');
}
{
  const trace = flipflopTrace('jk', [{ J: 0, K: 0 }]);
  assertTrace(trace);
  assert.equal(trace.steps[1].state.Q, '0');
  assert.equal(trace.steps[1].state.action, 'hold');
}

// ---- JK characteristic equation Q(t+1) = J·Q' + K'·Q ---------------------
for (const qInit of [0, 1]) {
  for (const j of [0, 1]) {
    for (const k of [0, 1]) {
      const pre = qInit === 1 ? [{ J: 1, K: 0 }] : [{ J: 0, K: 1 }];
      const trace = flipflopTrace('jk', [...pre, { J: j, K: k }]);
      const qNext = Number(trace.steps.at(-1).state.Q);
      const expected = (j & (1 - qInit)) | ((1 - k) & qInit);
      assert.equal(qNext, expected, `JK(${j},${k},Q=${qInit}): expected ${expected}`);
    }
  }
}

// ---- T flip-flop -----------------------------------------------------------
{
  const trace = flipflopTrace('t', [{ T: 1 }, { T: 1 }, { T: 1 }, { T: 1 }]);
  assertTrace(trace);
  const qs = [1, 2, 3, 4].map((i) => trace.steps[i].state.Q);
  assert.deepEqual(qs, ['1', '0', '1', '0']);
}

// ---- T characteristic equation Q(t+1) = T XOR Q ---------------------------
for (const qInit of [0, 1]) {
  for (const t of [0, 1]) {
    const pre = qInit === 1 ? [{ T: 1 }] : [];
    const trace = flipflopTrace('t', [...pre, { T: t }]);
    const qNext = Number(trace.steps.at(-1).state.Q);
    const expected = t ^ qInit;
    assert.equal(qNext, expected, `T(${t},Q=${qInit}): expected ${expected}`);
  }
}

// ---- Master-slave JK -------------------------------------------------------
{
  const trace = flipflopTrace('jk', [{ J: 1, K: 1 }, { J: 1, K: 1 }], 'masterslave');
  assertTrace(trace);
  assert.equal(trace.steps[1].state.Q, '1');
  assert.equal(trace.steps[2].state.Q, '0');
  assert.ok('note' in trace.steps[1], 'masterslave note must be present');
  assert.ok(trace.steps[1].note.toLowerCase().includes('race'), 'note must mention race');
}

// ---- Trace structure -------------------------------------------------------
{
  const trace = flipflopTrace('d', [{ D: 1 }]);
  assert.deepEqual(trace.steps[0].changed, [], 'step 0 must have no changes');
  assert.equal(trace.domain, 'flipflop');
}
{
  const trace = flipflopTrace('jk', [{ J: 1, K: 0 }, { J: 0, K: 1 }, { J: 1, K: 1 }]);
  for (let i = 0; i < trace.steps.length; i++) {
    assert.equal(trace.steps[i].index, i, `step index ${i} out of order`);
  }
}

// Q_bar must always be the complement of Q (when Q is not '_')
{
  const trace = flipflopTrace('jk', [{ J: 1, K: 0 }, { J: 1, K: 1 }, { J: 0, K: 1 }]);
  for (const step of trace.steps) {
    if (step.state.Q !== '_') {
      assert.notEqual(step.state.Q, step.state.Q_bar, `Q and Q_bar must differ at step ${step.index}`);
    }
  }
}

// ---- Triggers --------------------------------------------------------------
{
  const trace = flipflopTrace('d', [{ D: 1 }], 'negedge');
  assertTrace(trace);
  assert.equal(trace.steps[1].state.Q, '1');
}
{
  const trace = flipflopTrace('sr', [{ S: 1, R: 0 }], 'highlevel');
  assertTrace(trace);
  assert.equal(trace.steps[1].state.Q, '1');
}

// ---- Validation errors -----------------------------------------------------
assert.throws(() => flipflopTrace('xor', [{ D: 0 }]), /ff_type/i);
assert.throws(() => flipflopTrace('d', [{ D: 0 }], 'clock'), /trigger/i);
assert.throws(() => flipflopTrace('sr', [{ S: 1 }]), /missing/i);
assert.throws(() => flipflopTrace('d', [{ D: 2 }]), /0 or 1/i);
assert.throws(() => flipflopTrace('d', []), /non-empty/i);

// ---- Checker ---------------------------------------------------------------
{
  const spec = { ff_type: 'sr', inputs: [{ S: 1, R: 0 }], trigger: 'posedge', cycle: 1 };
  assert.ok(checkFlipflop(spec, '1').correct);
  assert.ok(checkFlipflop(spec, 1).correct);
  assert.equal(checkFlipflop(spec, '0').error_category, 'complement_given');
}
{
  const spec = { ff_type: 'd', inputs: [{ D: 1 }], trigger: 'posedge', cycle: 1 };
  assert.equal(checkFlipflop(spec, '0').error_category, 'complement_given');
  assert.equal(checkFlipflop(spec, 'x').error_category, 'invalid_format');
  assert.equal(checkFlipflop(spec, true).error_category, 'invalid_format');
}
{
  const badSpec = { ff_type: 'xx', inputs: [{ D: 1 }], trigger: 'posedge', cycle: 1 };
  assert.equal(checkFlipflop(badSpec, '0').error_category, 'invalid_format');
}
{
  const spec = { ff_type: 'sr', inputs: [{ S: 1, R: 1 }], trigger: 'posedge', cycle: 1 };
  assert.equal(checkFlipflop(spec, '0').error_category, 'wrong_state');
}

console.log(`flipflop: ${count} vectors, SR/D/JK/T characteristic equations verified, master-slave note checked`);
