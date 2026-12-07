import assert from 'node:assert/strict';
import { countersTrace, checkCounters } from './counters.ts';
import { assertTrace } from './trace.ts';
import { runVectors } from './vectorcheck.mjs';

// --- Shared vectors ---
const count = runVectors('counters', (i) =>
  countersTrace(
    i.counter_type,
    i.mod,
    i.cycles ?? 16,
    i.direction ?? 'up',
    i.initial ?? 0,
  ),
);

// --- Structure ---
{
  const trace = countersTrace('sync', 16, 4, 'up', 0);
  assertTrace(trace);
  assert.equal(trace.steps[0].changed.length, 0, 'step 0 has no changes');
  assert.equal(trace.domain, 'counters');
}

// --- Ripple counter ---
{
  const trace = countersTrace('ripple', 16, 16, 'up', 0);
  assertTrace(trace);
  const counts = trace.steps.map((s) => s.state.count);
  // 17 steps: initial 0 + 16 clocks; last wraps to 0
  assert.deepEqual(counts, [...Array.from({ length: 16 }, (_, i) => i), 0]);
  // carry on wrap
  assert.equal(trace.steps.at(-1).state.carry_out, '1');
  // propagation present in every clock step
  for (const step of trace.steps.slice(1)) {
    assert.ok(Array.isArray(step.state.propagation), 'propagation is array');
  }
}

// --- Synchronous counter ---
{
  const trace = countersTrace('sync', 16, 16, 'up', 0);
  const counts = trace.steps.map((s) => s.state.count);
  assert.deepEqual(counts, [...Array.from({ length: 16 }, (_, i) => i), 0]);
  assert.equal(trace.steps.at(-1).state.carry_out, '1');
}

// --- Mod-10 up ---
{
  const trace = countersTrace('mod', 10, 10, 'up', 0);
  assertTrace(trace);
  const counts = trace.steps.map((s) => s.state.count);
  assert.deepEqual(counts, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 0]);
  assert.equal(trace.steps.at(-1).state.carry_out, '1');
}

// --- Mod-10 down ---
{
  const trace = countersTrace('mod', 10, 10, 'down', 9);
  const counts = trace.steps.map((s) => s.state.count);
  assert.deepEqual(counts, [9, 8, 7, 6, 5, 4, 3, 2, 1, 0, 9]);
  assert.equal(trace.steps.at(-1).state.borrow_out, '1');
}

// --- Self-correcting mod=5 (4-6-7-3-1 sequence) ---
{
  const trace = countersTrace('selfc', 5, 10, 'up', 4);
  assertTrace(trace);
  const counts = trace.steps.slice(1).map((s) => s.state.count);
  assert.deepEqual(counts, [6, 7, 3, 1, 4, 6, 7, 3, 1, 4]);
}

// --- Self-correcting mod=10 with invalid initial ---
{
  const trace = countersTrace('selfc', 10, 2, 'up', 12);
  assert.equal(trace.steps[0].state.invalid_state, true, 'initial=12 is invalid');
  assert.equal(trace.steps[1].state.count, 0, 'corrected to 0');
  assert.equal(trace.steps[1].state.invalid_state, false, 'step 1 is valid');
}

// --- 74192 BCD up ---
{
  const trace = countersTrace('ic74192', 10, 10, 'up', 0);
  assertTrace(trace);
  const counts = trace.steps.map((s) => s.state.count);
  assert.deepEqual(counts, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 0]);
  assert.equal(trace.steps.at(-1).state.carry_out, '1');
  assert.equal(trace.steps.at(-1).state.borrow_out, '0');
}

// --- 74192 BCD down ---
{
  const trace = countersTrace('ic74192', 10, 10, 'down', 9);
  const counts = trace.steps.map((s) => s.state.count);
  assert.deepEqual(counts, [9, 8, 7, 6, 5, 4, 3, 2, 1, 0, 9]);
  assert.equal(trace.steps.at(-1).state.borrow_out, '1');
  assert.equal(trace.steps.at(-1).state.carry_out, '0');
}

// --- Validation ---
assert.throws(() => countersTrace('bogus', 10, 4), /counter_type/);
assert.throws(() => countersTrace('ic74192', 8, 4), /mod must be 10/);
assert.throws(() => countersTrace('mod', 1, 4), /mod must be an integer from 2/);
assert.throws(() => countersTrace('mod', 17, 4), /mod must be an integer/);
assert.throws(() => countersTrace('sync', 16, 0), /cycles/);
assert.throws(() => countersTrace('sync', 16, 4, 'sideways'), /direction/);
assert.throws(() => countersTrace('sync', 16, 4, 'up', 16), /initial/);

// --- checkCounters ---
{
  const spec = { counter_type: 'sync', mod: 16, direction: 'up', initial: 0, cycle: 5 };
  assert.ok(checkCounters(spec, 5).correct, 'correct answer passes');
  assert.ok(checkCounters(spec, '5').correct, 'integer text accepted');
  assert.equal(checkCounters(spec, 10).error_category, 'wrong_count');
  assert.equal(checkCounters(spec, 4).error_category, 'off_by_one');
  // Up from 0, cycle 3 -> 3. Down from 0, cycle 3 -> 13 (mod 16)
  const spec2 = { counter_type: 'sync', mod: 16, direction: 'up', initial: 0, cycle: 3 };
  assert.equal(checkCounters(spec2, 13).error_category, 'wrong_direction');
  assert.equal(checkCounters(spec, 'abc').error_category, 'invalid_format');
}

console.log(`counters: ${count} vectors, all structural checks passed`);
