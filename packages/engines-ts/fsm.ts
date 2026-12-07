/**
 * Domain: fsm. Mealy and Moore FSM analysis, sequence detector stepping,
 * and implication-table reduction.
 *
 * explanation_keys emitted:
 *   fsm.start                        initial state loaded, no input consumed yet
 *   fsm.mealy.transition             one Mealy step: output depends on state and input
 *   fsm.moore.transition             one Moore step: output depends only on the new state
 *   fsm.implication.init             implication table initialised with all state pairs
 *   fsm.implication.output_check     pairs with differing outputs marked distinguishable (X)
 *   fsm.implication.propagate        iterative marking of pairs whose required transitions lead to X
 *   fsm.implication.result           final equivalent pairs and reduced state set identified
 *
 * error_category values from checkFsm:
 *   wrong_output     the output sequence does not match
 *   wrong_state      the final state does not match
 *   off_by_one       the output sequence is a one-step timing shift of the expected
 *   invalid_format   the answer could not be parsed as expected
 */

import type { StepTrace, TraceStep, Verdict } from './trace';

// ---------------------------------------------------------------------------
// Validation helpers
// ---------------------------------------------------------------------------

function validateFsm(
  machineType: string,
  states: string[],
  transitions: Record<string, Record<string, string>>,
  outputMap: Record<string, unknown>,
): void {
  if (machineType !== 'mealy' && machineType !== 'moore') {
    throw new Error("machineType must be 'mealy' or 'moore'");
  }
  if (!Array.isArray(states) || states.length === 0) {
    throw new Error('states must be a non-empty array');
  }
  for (const s of states) {
    if (typeof s !== 'string' || s === '') {
      throw new Error('Each state must be a non-empty string');
    }
  }
  if (typeof transitions !== 'object' || transitions === null || Array.isArray(transitions)) {
    throw new Error('transitions must be an object');
  }
  for (const [state, edges] of Object.entries(transitions)) {
    if (!states.includes(state)) {
      throw new Error(`transitions key ${state} is not in states`);
    }
    if (typeof edges !== 'object' || edges === null || Array.isArray(edges)) {
      throw new Error(`transitions[${state}] must be an object`);
    }
    for (const [inp, nxt] of Object.entries(edges)) {
      if (inp !== '0' && inp !== '1') {
        throw new Error(`Input key ${inp} in transitions[${state}] must be "0" or "1"`);
      }
      if (!states.includes(nxt)) {
        throw new Error(`transitions[${state}][${inp}] = ${nxt} is not in states`);
      }
    }
  }
  if (typeof outputMap !== 'object' || outputMap === null || Array.isArray(outputMap)) {
    throw new Error('outputMap must be an object');
  }
  if (machineType === 'moore') {
    for (const state of states) {
      if (!(state in outputMap)) {
        throw new Error(`outputMap missing entry for state ${state} (Moore machine)`);
      }
      if (String(outputMap[state]) !== '0' && String(outputMap[state]) !== '1') {
        throw new Error(`outputMap[${state}] must be "0" or "1"`);
      }
    }
  } else {
    for (const state of states) {
      if (!(state in outputMap)) {
        throw new Error(`outputMap missing entry for state ${state} (Mealy machine)`);
      }
      const stateMap = outputMap[state];
      if (typeof stateMap !== 'object' || stateMap === null || Array.isArray(stateMap)) {
        throw new Error(`outputMap[${state}] must be an object for Mealy machine`);
      }
      const mealy = stateMap as Record<string, unknown>;
      for (const inp of ['0', '1']) {
        if (!(inp in mealy)) {
          throw new Error(`outputMap[${state}] missing key "${inp}" (Mealy machine)`);
        }
        if (String(mealy[inp]) !== '0' && String(mealy[inp]) !== '1') {
          throw new Error(`outputMap[${state}]["${inp}"] must be "0" or "1"`);
        }
      }
    }
  }
}

function validateInitialState(states: string[], initialState: string): void {
  if (!states.includes(initialState)) {
    throw new Error(`initialState ${initialState} is not in states`);
  }
}

// ---------------------------------------------------------------------------
// Utility
// ---------------------------------------------------------------------------

function allPairs(states: string[]): [string, string][] {
  const result: [string, string][] = [];
  for (let i = 0; i < states.length; i += 1) {
    for (let j = i + 1; j < states.length; j += 1) {
      result.push([states[i], states[j]]);
    }
  }
  return result;
}

function pairKey(s1: string, s2: string): string {
  return `${s1}-${s2}`;
}

function verdict(
  correct: boolean,
  partialCredit: number,
  firstWrongPosition: number | null,
  errorCategory: string | null,
): Verdict {
  return {
    correct,
    partial_credit: partialCredit,
    first_wrong_position: firstWrongPosition,
    error_category: correct ? null : errorCategory,
  };
}

// ---------------------------------------------------------------------------
// Public functions
// ---------------------------------------------------------------------------

export function fsmTrace(
  machineType: string,
  states: string[],
  transitions: Record<string, Record<string, string>>,
  initialState: string,
  inputSequence: number[],
  outputMap: Record<string, unknown>,
): StepTrace {
  validateFsm(machineType, states, transitions, outputMap);
  validateInitialState(states, initialState);
  if (!Array.isArray(inputSequence)) {
    throw new Error('inputSequence must be an array of integers');
  }
  for (const bit of inputSequence) {
    if (bit !== 0 && bit !== 1) {
      throw new Error('Each element of inputSequence must be 0 or 1');
    }
  }

  function mooreOutput(state: string): string {
    return String((outputMap as Record<string, unknown>)[state]);
  }

  function mealyOutput(state: string, inp: string): string {
    const sm = (outputMap as Record<string, Record<string, unknown>>)[state];
    return String(sm[inp]);
  }

  const initOutput = machineType === 'moore' ? mooreOutput(initialState) : '-';

  const steps: TraceStep[] = [
    {
      index: 0,
      label: 'Initial state',
      state: {
        state: initialState,
        input: '-',
        next_state: initialState,
        output: initOutput,
        cycle: 0,
      },
      changed: [],
      explanation_key: 'fsm.start',
    },
  ];

  let current = initialState;
  for (let i = 0; i < inputSequence.length; i += 1) {
    const inp = String(inputSequence[i]);
    const nextState = transitions[current][inp];
    let output: string;
    let key: string;
    if (machineType === 'moore') {
      output = mooreOutput(nextState);
      key = 'fsm.moore.transition';
    } else {
      output = mealyOutput(current, inp);
      key = 'fsm.mealy.transition';
    }

    const prevState = steps[steps.length - 1].state;
    const newStateObj: Record<string, unknown> = {
      state: nextState,
      input: inp,
      next_state: nextState,
      output,
      cycle: i + 1,
    };
    const changed = (Object.keys(newStateObj) as string[]).filter(
      (k) => newStateObj[k] !== prevState[k],
    );

    steps.push({
      index: i + 1,
      label: `Cycle ${i + 1}: input ${inp} \u2192 ${nextState}, output ${output}`,
      state: newStateObj,
      changed,
      explanation_key: key,
    });
    current = nextState;
  }

  const trace: StepTrace = { version: 1, domain: 'fsm', steps };
  return trace;
}

export function fsmImplication(
  machineType: string,
  states: string[],
  transitions: Record<string, Record<string, string>>,
  outputMap: Record<string, unknown>,
): StepTrace {
  validateFsm(machineType, states, transitions, outputMap);

  const pairs = allPairs(states);
  const table: Record<string, string> = {};
  for (const [s1, s2] of pairs) {
    table[pairKey(s1, s2)] = '?';
  }

  function outputFor(state: string, inp?: string): string {
    if (machineType === 'moore') {
      return String((outputMap as Record<string, unknown>)[state]);
    }
    const sm = (outputMap as Record<string, Record<string, unknown>>)[state];
    return String(sm[inp!]);
  }

  const steps: TraceStep[] = [];

  function addStep(
    label: string,
    phase: string,
    tableSnap: Record<string, string>,
    equivPairs: string[],
    reduced: string[],
  ): void {
    const idx = steps.length;
    steps.push({
      index: idx,
      label,
      state: {
        table: { ...tableSnap },
        phase,
        equivalent_pairs: [...equivPairs],
        reduced_states: [...reduced],
      },
      changed: idx === 0 ? [] : ['table', 'equivalent_pairs', 'reduced_states'],
      explanation_key: `fsm.implication.${phase}`,
    });
  }

  // Step 0: initialise
  addStep('Initialise implication table', 'init', table, [], []);

  // Step 1: output check
  if (machineType === 'moore') {
    for (const [s1, s2] of pairs) {
      if (outputFor(s1) !== outputFor(s2)) {
        table[pairKey(s1, s2)] = 'X';
      }
    }
  } else {
    for (const [s1, s2] of pairs) {
      for (const inp of ['0', '1']) {
        if (outputFor(s1, inp) !== outputFor(s2, inp)) {
          table[pairKey(s1, s2)] = 'X';
          break;
        }
      }
    }
  }
  addStep('Mark pairs with differing outputs as distinguishable', 'output_check', table, [], []);

  // Iterative propagation
  let anyChanged = true;
  while (anyChanged) {
    anyChanged = false;
    for (const [s1, s2] of pairs) {
      const pk = pairKey(s1, s2);
      if (table[pk] === 'X') continue;
      for (const inp of ['0', '1']) {
        let n1 = transitions[s1][inp];
        let n2 = transitions[s2][inp];
        if (n1 === n2) continue;
        const i1 = states.indexOf(n1);
        const i2 = states.indexOf(n2);
        if (i1 > i2) {
          [n1, n2] = [n2, n1];
        }
        if (table[pairKey(n1, n2)] === 'X') {
          table[pk] = 'X';
          anyChanged = true;
          break;
        }
      }
    }
    if (anyChanged) {
      addStep(
        'Propagate: mark pairs whose implied transitions lead to X',
        'propagate',
        table,
        [],
        [],
      );
    }
  }

  // Mark remaining '?' as 'eq'
  for (const k of Object.keys(table)) {
    if (table[k] === '?') {
      table[k] = 'eq';
    }
  }

  const equivPairs = Object.entries(table)
    .filter(([, v]) => v === 'eq')
    .map(([k]) => k);

  // Union-find for reduced states
  const parent: Record<string, string> = {};
  for (const s of states) parent[s] = s;

  function find(x: string): string {
    while (parent[x] !== x) {
      parent[x] = parent[parent[x]];
      x = parent[x];
    }
    return x;
  }

  function union(x: string, y: string): void {
    parent[find(x)] = find(y);
  }

  for (const [s1, s2] of pairs) {
    if (table[pairKey(s1, s2)] === 'eq') {
      union(s1, s2);
    }
  }

  const reduced: string[] = [];
  for (const s of states) {
    const root = find(s);
    if (!reduced.includes(root)) {
      reduced.push(root);
    }
  }

  addStep(
    'Implication table complete: equivalent and distinguishable pairs identified',
    'result',
    table,
    equivPairs,
    reduced,
  );

  const trace: StepTrace = { version: 1, domain: 'fsm', steps };
  return trace;
}

export function checkFsm(spec: Record<string, unknown>, answer: unknown): Verdict {
  let trace: StepTrace;
  try {
    trace = fsmTrace(
      spec['machine_type'] as string,
      spec['states'] as string[],
      spec['transitions'] as Record<string, Record<string, string>>,
      spec['initial_state'] as string,
      spec['input_sequence'] as number[],
      spec['output_map'] as Record<string, unknown>,
    );
  } catch {
    return verdict(false, 0.0, null, 'invalid_format');
  }

  const question = (spec['question'] as string | undefined) ?? 'output_sequence';
  const steps = trace.steps;
  const finalState = steps[steps.length - 1].state['state'] as string;

  if (question === 'final_state') {
    if (typeof answer !== 'string' || !(spec['states'] as string[]).includes(answer.trim())) {
      return verdict(false, 0.0, null, 'invalid_format');
    }
    if (answer.trim() === finalState) {
      return verdict(true, 1.0, null, null);
    }
    return verdict(false, 0.0, null, 'wrong_state');
  }

  // question === 'output_sequence'
  if (typeof answer !== 'string') {
    return verdict(false, 0.0, null, 'invalid_format');
  }
  const cleaned = answer.trim().replace(/ /g, '');
  if (!/^[01]*$/.test(cleaned)) {
    return verdict(false, 0.0, null, 'invalid_format');
  }

  const expectedOutputs = steps
    .slice(1)
    .filter((s) => s.state['output'] !== '-')
    .map((s) => s.state['output'] as string)
    .join('');

  if (cleaned === expectedOutputs) {
    return verdict(true, 1.0, null, null);
  }

  const n = expectedOutputs.length;
  if (cleaned.length === n && n >= 4) {
    function hamming(a: string, b: string): number {
      let d = 0;
      for (let k = 0; k < a.length; k += 1) {
        if (a[k] !== b[k]) d += 1;
      }
      return d;
    }
    if (cleaned.slice(0, n - 1) === expectedOutputs.slice(1) && hamming(cleaned, expectedOutputs) >= 2) {
      return verdict(false, 0.0, null, 'off_by_one');
    }
    if (cleaned.slice(1) === expectedOutputs.slice(0, n - 1) && hamming(cleaned, expectedOutputs) >= 2) {
      return verdict(false, 0.0, null, 'off_by_one');
    }
  }

  return verdict(false, 0.0, null, 'wrong_output');
}
