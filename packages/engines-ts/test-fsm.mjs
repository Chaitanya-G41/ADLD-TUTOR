import assert from 'node:assert/strict';
import { fsmTrace, fsmImplication, checkFsm } from './fsm.ts';
import { assertTrace } from './trace.ts';
import { runVectors } from './vectorcheck.mjs';

// ---------------------------------------------------------------------------
// Shared test machines
// ---------------------------------------------------------------------------

const MOORE_1011 = {
  machineType: 'moore',
  states: ['S0', 'S1', 'S2', 'S3', 'S4'],
  transitions: {
    S0: { '0': 'S0', '1': 'S1' },
    S1: { '0': 'S2', '1': 'S1' },
    S2: { '0': 'S0', '1': 'S3' },
    S3: { '0': 'S2', '1': 'S4' },
    S4: { '0': 'S2', '1': 'S1' },
  },
  initialState: 'S0',
  outputMap: { S0: '0', S1: '0', S2: '0', S3: '0', S4: '1' },
};

const MEALY_11 = {
  machineType: 'mealy',
  states: ['A', 'B'],
  transitions: {
    A: { '0': 'A', '1': 'B' },
    B: { '0': 'A', '1': 'B' },
  },
  initialState: 'A',
  outputMap: {
    A: { '0': '0', '1': '0' },
    B: { '0': '0', '1': '1' },
  },
};

const IMPLICATION_4STATE = {
  machineType: 'moore',
  states: ['A', 'B', 'C', 'D'],
  transitions: {
    A: { '0': 'B', '1': 'C' },
    B: { '0': 'A', '1': 'D' },
    C: { '0': 'D', '1': 'A' },
    D: { '0': 'C', '1': 'B' },
  },
  outputMap: { A: '0', B: '0', C: '1', D: '1' },
};

// ---------------------------------------------------------------------------
// Shared vectors
// ---------------------------------------------------------------------------

function makeTrace(inp) {
  if (inp.fn === 'implication') {
    return fsmImplication(inp.machine_type, inp.states, inp.transitions, inp.output_map);
  }
  return fsmTrace(inp.machine_type, inp.states, inp.transitions, inp.initial_state, inp.input_sequence, inp.output_map);
}

const count = runVectors('fsm', makeTrace);

// ---------------------------------------------------------------------------
// fsm_trace tests
// ---------------------------------------------------------------------------

// Step 0 has no input consumed, changed=[]
const moore1011trace = fsmTrace(
  MOORE_1011.machineType, MOORE_1011.states, MOORE_1011.transitions,
  MOORE_1011.initialState, [1, 0, 1, 1], MOORE_1011.outputMap,
);
assertTrace(moore1011trace);
assert.equal(moore1011trace.steps[0].state.input, '-');
assert.equal(moore1011trace.steps[0].state.cycle, 0);
assert.deepEqual(moore1011trace.steps[0].changed, []);
assert.equal(moore1011trace.steps[0].explanation_key, 'fsm.start');

// Final state after 1,0,1,1 must be S4 with output 1
const mooreLastStep = moore1011trace.steps.at(-1);
assert.equal(mooreLastStep.state.state, 'S4');
assert.equal(mooreLastStep.state.output, '1');

// Step count: 4 inputs + 1 initial step
assert.equal(moore1011trace.steps.length, 5);

// Moore explanation keys
for (const step of moore1011trace.steps.slice(1)) {
  assert.equal(step.explanation_key, 'fsm.moore.transition');
}

// Step indices are sequential
moore1011trace.steps.forEach((step, i) => assert.equal(step.index, i));

// Mealy: step 0 output is '-'
const mealy11trace = fsmTrace(
  MEALY_11.machineType, MEALY_11.states, MEALY_11.transitions,
  MEALY_11.initialState, [0, 1, 1, 0, 1, 1], MEALY_11.outputMap,
);
assertTrace(mealy11trace);
assert.equal(mealy11trace.steps[0].state.output, '-');
assert.deepEqual(mealy11trace.steps[0].changed, []);
assert.equal(mealy11trace.steps[0].explanation_key, 'fsm.start');

// Mealy 11 overlapping: outputs should be 0,0,1,0,0,1
const mealyOutputs = mealy11trace.steps.slice(1).map((s) => s.state.output);
assert.deepEqual(mealyOutputs, ['0', '0', '1', '0', '0', '1']);

// Mealy explanation keys
for (const step of mealy11trace.steps.slice(1)) {
  assert.equal(step.explanation_key, 'fsm.mealy.transition');
}

// T flip-flop: 4 toggles return to initial state
const tFF = {
  machineType: 'moore',
  states: ['Q0', 'Q1'],
  transitions: { Q0: { '0': 'Q0', '1': 'Q1' }, Q1: { '0': 'Q1', '1': 'Q0' } },
  initialState: 'Q0',
  outputMap: { Q0: '0', Q1: '1' },
};
const tFFTrace = fsmTrace(tFF.machineType, tFF.states, tFF.transitions, tFF.initialState, [1, 1, 1, 1], tFF.outputMap);
assertTrace(tFFTrace);
assert.equal(tFFTrace.steps.at(-1).state.state, 'Q0');
assert.equal(tFFTrace.steps.at(-1).state.output, '0');

// Empty input sequence: just the initial step
const emptyTrace = fsmTrace(
  MOORE_1011.machineType, MOORE_1011.states, MOORE_1011.transitions,
  MOORE_1011.initialState, [], MOORE_1011.outputMap,
);
assert.equal(emptyTrace.steps.length, 1);

// Domain is 'fsm'
assert.equal(moore1011trace.domain, 'fsm');

// ---------------------------------------------------------------------------
// fsm_implication tests
// ---------------------------------------------------------------------------

const implTrace = fsmImplication(
  IMPLICATION_4STATE.machineType, IMPLICATION_4STATE.states,
  IMPLICATION_4STATE.transitions, IMPLICATION_4STATE.outputMap,
);
assertTrace(implTrace);

const implFinal = implTrace.steps.at(-1).state;
assert.ok(implFinal.equivalent_pairs.includes('A-B'), 'A-B should be equivalent');
assert.ok(implFinal.equivalent_pairs.includes('C-D'), 'C-D should be equivalent');
assert.equal(implFinal.reduced_states.length, 2, 'should reduce to 2 states');

// Distinguishable pairs
for (const pair of ['A-C', 'A-D', 'B-C', 'B-D']) {
  assert.equal(implFinal.table[pair], 'X', `${pair} should be distinguishable`);
}

// Phase sequence
const phases = implTrace.steps.map((s) => s.state.phase);
assert.equal(phases[0], 'init');
assert.equal(phases[1], 'output_check');
assert.equal(phases.at(-1), 'result');

// Step 0 changed is empty
assert.deepEqual(implTrace.steps[0].changed, []);

// Already minimal machine (different outputs) has no equivalent pairs
const minimalImpl = fsmImplication(
  'moore',
  ['X', 'Y'],
  { X: { '0': 'Y', '1': 'X' }, Y: { '0': 'X', '1': 'Y' } },
  { X: '0', Y: '1' },
);
assertTrace(minimalImpl);
assert.deepEqual(minimalImpl.steps.at(-1).state.equivalent_pairs, []);
assert.equal(minimalImpl.steps.at(-1).state.reduced_states.length, 2);

// All-equivalent machine reduces to 1 state
const allEqImpl = fsmImplication(
  'moore',
  ['A', 'B'],
  { A: { '0': 'A', '1': 'B' }, B: { '0': 'A', '1': 'B' } },
  { A: '0', B: '0' },
);
assertTrace(allEqImpl);
assert.ok(allEqImpl.steps.at(-1).state.equivalent_pairs.includes('A-B'));
assert.equal(allEqImpl.steps.at(-1).state.reduced_states.length, 1);

// ---------------------------------------------------------------------------
// checkFsm tests
// ---------------------------------------------------------------------------

const mooreSpec = {
  machine_type: 'moore',
  states: MOORE_1011.states,
  transitions: MOORE_1011.transitions,
  initial_state: MOORE_1011.initialState,
  input_sequence: [1, 0, 1, 1],
  output_map: MOORE_1011.outputMap,
  question: 'output_sequence',
};

const mealySpec = {
  machine_type: 'mealy',
  states: MEALY_11.states,
  transitions: MEALY_11.transitions,
  initial_state: MEALY_11.initialState,
  input_sequence: [0, 1, 1, 0, 1, 1],
  output_map: MEALY_11.outputMap,
  question: 'output_sequence',
};

// Correct Moore output sequence
assert.ok(checkFsm(mooreSpec, '0001').correct);
assert.equal(checkFsm(mooreSpec, '0001').partial_credit, 1.0);

// Wrong output sequence
assert.equal(checkFsm(mooreSpec, '0000').error_category, 'wrong_output');
assert.equal(checkFsm(mooreSpec, '0000').partial_credit, 0.0);

// Correct Mealy output sequence
assert.ok(checkFsm(mealySpec, '001001').correct);

// Correct final state
assert.ok(checkFsm({ ...mooreSpec, question: 'final_state' }, 'S4').correct);
assert.equal(checkFsm({ ...mooreSpec, question: 'final_state' }, 'S0').error_category, 'wrong_state');

// Invalid formats
assert.equal(checkFsm(mooreSpec, 'abc').error_category, 'invalid_format');
assert.equal(checkFsm(mooreSpec, 123).error_category, 'invalid_format');
assert.equal(checkFsm({ ...mooreSpec, question: 'final_state' }, 'Z').error_category, 'invalid_format');

// ---------------------------------------------------------------------------
// Input validation
// ---------------------------------------------------------------------------

for (const call of [
  () => fsmTrace('nfa', ['A'], { A: { '0': 'A', '1': 'A' } }, 'A', [0], { A: '0' }),
  () => fsmTrace('moore', ['A'], { A: { '0': 'A', '1': 'A' } }, 'Z', [0], { A: '0' }),
  () => fsmTrace('moore', ['A'], { A: { '0': 'A', '1': 'A' } }, 'A', [2], { A: '0' }),
  () => fsmTrace('moore', ['A'], { A: { '0': 'Z', '1': 'A' } }, 'A', [0], { A: '0' }),
  () => fsmImplication('nfa', ['A', 'B'], { A: { '0': 'B', '1': 'A' }, B: { '0': 'A', '1': 'B' } }, { A: '0', B: '1' }),
]) {
  assert.throws(call);
}

console.log(`fsm: ${count} vectors checked`);
