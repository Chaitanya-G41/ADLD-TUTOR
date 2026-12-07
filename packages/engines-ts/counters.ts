/**
 * Domain: counters. Ripple vs synchronous, Mod-N, self-correcting with lock-out, 74192 BCD.
 *
 * Sources: Givone, Digital Principles and Design, Chapter 7;
 *          RVCE Lab Manual Exp 6 (BCD counter), Exp 7 (4-6-7-3-1 counter, 74192).
 *
 * explanation_keys emitted:
 *   counters.start           initial state loaded
 *   counters.ripple          ripple (asynchronous) counter step
 *   counters.sync            synchronous counter step
 *   counters.mod             Mod-N counter step
 *   counters.selfc           self-correcting counter step (invalid state detected/corrected)
 *   counters.selfc.valid     self-correcting counter step (valid, advancing normally)
 *   counters.ic74192.up      74192 BCD up-count step
 *   counters.ic74192.down    74192 BCD down-count step
 *   counters.carry           carry output generated
 *   counters.borrow          borrow output generated
 *
 * error_category values from checkCounters:
 *   wrong_count       answer does not match expected count
 *   off_by_one        answer is off by exactly one
 *   wrong_direction   student counted in the opposite direction
 *   invalid_format    answer is not a parseable integer
 */
import type { StepTrace, TraceStep, Verdict } from './trace';

const COUNTER_TYPES = ['ripple', 'sync', 'mod', 'selfc', 'ic74192'] as const;
type CounterType = (typeof COUNTER_TYPES)[number];

// RVCE Lab Exp 7: explicit 4-6-7-3-1 sequence for selfc mod=5
const SELFC_MOD5_SEQ = [4, 6, 7, 3, 1];
const SELFC_MOD5_VALID = new Set(SELFC_MOD5_SEQ);

function bits(value: number): string {
  return (value & 0xf).toString(2).padStart(4, '0');
}

function toInt(value: unknown): number {
  if (typeof value === 'boolean') throw new Error('not an integer');
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) throw new Error('not an integer');
    if (Number.isInteger(value)) return value;
    throw new Error('not an integer');
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (/^[+-]?[0-9]+$/.test(trimmed)) return parseInt(trimmed, 10);
  }
  throw new Error('not an integer');
}

function validate(counterType: string, mod: number, cycles: number, direction: string, initial: number): void {
  if (!(COUNTER_TYPES as readonly string[]).includes(counterType)) {
    throw new Error(`counter_type must be one of ${COUNTER_TYPES.join(', ')}`);
  }
  if (!Number.isInteger(mod) || mod < 2 || mod > 16) {
    throw new Error('mod must be an integer from 2 to 16');
  }
  if (counterType === 'ic74192' && mod !== 10) {
    throw new Error('ic74192 is a BCD counter; mod must be 10');
  }
  if (!Number.isInteger(cycles) || cycles < 1 || cycles > 64) {
    throw new Error('cycles must be an integer from 1 to 64');
  }
  if (direction !== 'up' && direction !== 'down') {
    throw new Error("direction must be 'up' or 'down'");
  }
  if (!Number.isInteger(initial) || initial < 0 || initial > 15) {
    throw new Error('initial must be an integer from 0 to 15');
  }
}

interface CounterState {
  Q: string;
  count: number;
  carry_out: string;
  borrow_out: string;
  invalid_state: boolean;
  cycle: number;
  propagation: number[];
}

function makeStep(
  index: number,
  label: string,
  state: CounterState,
  changed: string[],
  explanationKey: string,
  note?: string,
): TraceStep {
  const step: TraceStep = {
    index,
    label,
    state: { ...state } as unknown as Record<string, unknown>,
    changed,
    explanation_key: explanationKey,
  };
  if (note !== undefined) step.note = note;
  return step;
}

// ---------------------------------------------------------------------------
// Individual builders
// ---------------------------------------------------------------------------

function buildRipple(mod: number, cycles: number, direction: string, initial: number): TraceStep[] {
  let count = initial & 0xf;
  const steps: TraceStep[] = [];
  const state: CounterState = {
    Q: bits(count),
    count,
    carry_out: '0',
    borrow_out: '0',
    invalid_state: false,
    cycle: 0,
    propagation: [],
  };
  steps.push(makeStep(0, `Load initial count ${count}`, state, [], 'counters.start'));

  for (let cycle = 1; cycle <= cycles; cycle++) {
    const prev = count;
    if (direction === 'up') {
      count = (count + 1) & 0xf;
    } else {
      count = (count - 1 + 16) & 0xf;
    }

    const xor = prev ^ count;
    const changedBits: number[] = [];
    for (let bitPos = 3; bitPos >= 0; bitPos--) {
      if (xor & (1 << bitPos)) {
        changedBits.push(3 - bitPos); // 0=MSB, 3=LSB
      }
    }

    const carry =
      direction === 'up' && prev === mod - 1 && count === 0
        ? '1'
        : direction === 'up' && mod === 16 && prev === 15 && count === 0
          ? '1'
          : '0';

    state.Q = bits(count);
    state.count = count;
    state.carry_out = carry;
    state.cycle = cycle;
    state.propagation = changedBits;

    const changedKeys = ['Q', 'count', 'cycle', 'propagation'];
    if (carry === '1') changedKeys.push('carry_out');

    const note = changedBits.length ? `Bits that toggle (LSB first): [${changedBits.join(', ')}]` : undefined;
    steps.push(makeStep(cycle, `Clock ${cycle}: count ${prev} \u2192 ${count}`, state, changedKeys, 'counters.ripple', note));
  }
  return steps;
}

function buildSync(mod: number, cycles: number, direction: string, initial: number): TraceStep[] {
  let count = initial & 0xf;
  const steps: TraceStep[] = [];
  const state: CounterState = {
    Q: bits(count),
    count,
    carry_out: '0',
    borrow_out: '0',
    invalid_state: false,
    cycle: 0,
    propagation: [],
  };
  steps.push(makeStep(0, `Load initial count ${count}`, state, [], 'counters.start'));

  for (let cycle = 1; cycle <= cycles; cycle++) {
    const prev = count;
    if (direction === 'up') {
      count = (count + 1) & 0xf;
    } else {
      count = (count - 1 + 16) & 0xf;
    }

    let carry = '0';
    if (direction === 'up' && prev === mod - 1 && count === 0) carry = '1';
    if (mod === 16 && direction === 'up' && prev === 15) carry = '1';

    const prevCarry = steps[steps.length - 1].state['carry_out'] as string;
    state.Q = bits(count);
    state.count = count;
    state.carry_out = carry;
    state.cycle = cycle;
    state.propagation = [];

    const changedKeys = ['Q', 'count', 'cycle'];
    if (carry !== prevCarry) changedKeys.push('carry_out');

    steps.push(makeStep(cycle, `Clock ${cycle}: count ${prev} \u2192 ${count}`, state, changedKeys, 'counters.sync'));
  }
  return steps;
}

function buildMod(mod: number, cycles: number, direction: string, initial: number): TraceStep[] {
  let count = initial % mod;
  const steps: TraceStep[] = [];
  const state: CounterState = {
    Q: bits(count),
    count,
    carry_out: '0',
    borrow_out: '0',
    invalid_state: false,
    cycle: 0,
    propagation: [],
  };
  steps.push(makeStep(0, `Load initial count ${count} (Mod-${mod})`, state, [], 'counters.start'));

  for (let cycle = 1; cycle <= cycles; cycle++) {
    const prev = count;
    if (direction === 'up') {
      count = (count + 1) % mod;
    } else {
      count = (count - 1 + mod) % mod;
    }

    const carry = direction === 'up' && prev === mod - 1 ? '1' : '0';
    const borrow = direction === 'down' && prev === 0 ? '1' : '0';

    const prevCarry = steps[steps.length - 1].state['carry_out'] as string;
    const prevBorrow = steps[steps.length - 1].state['borrow_out'] as string;
    state.Q = bits(count);
    state.count = count;
    state.carry_out = carry;
    state.borrow_out = borrow;
    state.cycle = cycle;
    state.propagation = [];

    const changedKeys = ['Q', 'count', 'cycle'];
    if (carry !== prevCarry) changedKeys.push('carry_out');
    if (borrow !== prevBorrow) changedKeys.push('borrow_out');

    steps.push(makeStep(cycle, `Clock ${cycle}: count ${prev} \u2192 ${count}`, state, changedKeys, 'counters.mod'));
  }
  return steps;
}

function selfcNext(mod: number, count: number): [number, boolean] {
  if (mod === 5) {
    let nextCount: number;
    if (SELFC_MOD5_VALID.has(count)) {
      const idx = SELFC_MOD5_SEQ.indexOf(count);
      nextCount = SELFC_MOD5_SEQ[(idx + 1) % SELFC_MOD5_SEQ.length];
    } else {
      nextCount = SELFC_MOD5_SEQ[0];
    }
    return [nextCount, !SELFC_MOD5_VALID.has(nextCount)];
  }
  const nextCount = count >= mod ? 0 : (count + 1) % mod;
  return [nextCount, nextCount >= mod];
}

function buildSelfc(mod: number, cycles: number, _direction: string, initial: number): TraceStep[] {
  let count = initial;
  let isInvalid = mod === 5 ? !SELFC_MOD5_VALID.has(count) : count >= mod;

  const steps: TraceStep[] = [];
  const state: CounterState = {
    Q: bits(count),
    count,
    carry_out: '0',
    borrow_out: '0',
    invalid_state: isInvalid,
    cycle: 0,
    propagation: [],
  };
  const startNote = isInvalid ? 'Invalid state detected; will be corrected on first clock.' : undefined;
  steps.push(makeStep(0, `Load initial count ${count}`, state, [], 'counters.start', startNote));

  for (let cycle = 1; cycle <= cycles; cycle++) {
    const prev = count;
    const prevIsInvalid = isInvalid;
    [count, isInvalid] = selfcNext(mod, prev);

    let carry = '0';
    if (!prevIsInvalid) {
      if (mod === 5 && prev === 1 && count === 4) carry = '1';
      else if (mod !== 5 && prev === mod - 1 && count === 0) carry = '1';
    }

    const prevCarry = steps[steps.length - 1].state['carry_out'] as string;
    const prevInvalid = steps[steps.length - 1].state['invalid_state'] as boolean;
    state.Q = bits(count);
    state.count = count;
    state.carry_out = carry;
    state.invalid_state = isInvalid;
    state.cycle = cycle;
    state.propagation = [];

    const changedKeys = ['Q', 'count', 'cycle'];
    if (isInvalid !== prevInvalid) changedKeys.push('invalid_state');
    if (carry !== prevCarry) changedKeys.push('carry_out');

    let key: string;
    let label: string;
    if (prevIsInvalid) {
      key = 'counters.selfc';
      label = `Clock ${cycle}: invalid state ${prev} \u2192 corrected to ${count}`;
    } else if (isInvalid) {
      key = 'counters.selfc';
      label = `Clock ${cycle}: state ${count} is invalid (will correct next clock)`;
    } else {
      key = 'counters.selfc.valid';
      label = `Clock ${cycle}: count ${prev} \u2192 ${count}`;
    }

    steps.push(makeStep(cycle, label, state, changedKeys, key));
  }
  return steps;
}

function buildIc74192(mod: number, cycles: number, direction: string, initial: number): TraceStep[] {
  let count = initial % 10;
  const steps: TraceStep[] = [];
  const state: CounterState = {
    Q: bits(count),
    count,
    carry_out: '0',
    borrow_out: '0',
    invalid_state: false,
    cycle: 0,
    propagation: [],
  };
  steps.push(makeStep(0, `Load initial BCD count ${count}`, state, [], 'counters.start'));

  for (let cycle = 1; cycle <= cycles; cycle++) {
    const prev = count;
    let carry = '0';
    let borrow = '0';
    let key: string;

    if (direction === 'up') {
      count = (count + 1) % 10;
      carry = prev === 9 ? '1' : '0';
      key = 'counters.ic74192.up';
    } else {
      count = (count - 1 + 10) % 10;
      borrow = prev === 0 ? '1' : '0';
      key = 'counters.ic74192.down';
    }

    const prevCarry = steps[steps.length - 1].state['carry_out'] as string;
    const prevBorrow = steps[steps.length - 1].state['borrow_out'] as string;
    state.Q = bits(count);
    state.count = count;
    state.carry_out = carry;
    state.borrow_out = borrow;
    state.cycle = cycle;
    state.propagation = [];

    const changedKeys = ['Q', 'count', 'cycle'];
    if (carry !== prevCarry) changedKeys.push('carry_out');
    if (borrow !== prevBorrow) changedKeys.push('borrow_out');

    let note: string | undefined;
    if (carry === '1') note = 'Carry output active: counter wrapped 9 \u2192 0.';
    else if (borrow === '1') note = 'Borrow output active: counter wrapped 0 \u2192 9.';

    steps.push(makeStep(cycle, `Clock ${cycle}: BCD ${prev} \u2192 ${count}`, state, changedKeys, key, note));
  }
  return steps;
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

export function countersTrace(
  counterType: string,
  mod: number,
  cycles = 16,
  direction = 'up',
  initial = 0,
): StepTrace {
  validate(counterType, mod, cycles, direction, initial);
  let steps: TraceStep[];
  if (counterType === 'ripple') steps = buildRipple(mod, cycles, direction, initial);
  else if (counterType === 'sync') steps = buildSync(mod, cycles, direction, initial);
  else if (counterType === 'mod') steps = buildMod(mod, cycles, direction, initial);
  else if (counterType === 'selfc') steps = buildSelfc(mod, cycles, direction, initial);
  else steps = buildIc74192(mod, cycles, direction, initial);
  return { version: 1, domain: 'counters', steps };
}

export function checkCounters(spec: Record<string, unknown>, answer: unknown): Verdict {
  const counterType = String(spec['counter_type'] ?? '');
  const mod = Number(spec['mod'] ?? 0);
  const direction = String(spec['direction'] ?? 'up');
  const initial = Number(spec['initial'] ?? 0);
  const cycle = Number(spec['cycle'] ?? 0);

  let given: number;
  try {
    given = toInt(answer);
  } catch {
    return { correct: false, partial_credit: 0, first_wrong_position: null, error_category: 'invalid_format' };
  }

  const trace = countersTrace(counterType, mod, cycle, direction, initial);
  const expected = trace.steps[trace.steps.length - 1].state['count'] as number;

  if (given === expected) {
    return { correct: true, partial_credit: 1.0, first_wrong_position: null, error_category: null };
  }

  // Wrong direction?
  try {
    const opposite = direction === 'up' ? 'down' : 'up';
    const oppTrace = countersTrace(counterType, mod, cycle, opposite, initial);
    const oppExpected = oppTrace.steps[oppTrace.steps.length - 1].state['count'] as number;
    if (given === oppExpected) {
      return { correct: false, partial_credit: 0, first_wrong_position: null, error_category: 'wrong_direction' };
    }
  } catch {
    // ignore
  }

  // Off by one?
  if (Math.abs(given - expected) === 1) {
    return { correct: false, partial_credit: 0, first_wrong_position: null, error_category: 'off_by_one' };
  }

  return { correct: false, partial_credit: 0, first_wrong_position: null, error_category: 'wrong_count' };
}
