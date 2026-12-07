/**
 * Domain: divide, the browser twin of packages/engines-py/divide.py.
 * Unsigned integer division, restoring and non-restoring. Not trusted for grading.
 */
import type { StepTrace, TraceStep, Verdict } from './trace';

export type DivideMethod = 'restoring' | 'nonrestoring';
const METHODS: DivideMethod[] = ['restoring', 'nonrestoring'];

function verdict(correct: boolean, partial: number, first: number | null, category: string | null): Verdict {
  return { correct, partial_credit: partial, first_wrong_position: first, error_category: correct ? null : category };
}

function bits(value: number, width: number): string {
  const modulus = 2 ** width;
  return (((value % modulus) + modulus) % modulus).toString(2).padStart(width, '0');
}

function signed(text: string): number {
  const value = parseInt(text, 2);
  return text[0] === '1' ? value - 2 ** text.length : value;
}

function toInt(value: unknown): number {
  if (typeof value === 'number' && Number.isSafeInteger(value)) return value;
  if (typeof value === 'string' && /^[+-]?[0-9]+$/.test(value.trim())) return parseInt(value.trim(), 10);
  throw new Error('not an integer');
}

export function divideTrace(dividend: number, divisor: number, method: DivideMethod = 'restoring', width = 4): StepTrace {
  if (!METHODS.includes(method)) throw new Error(`method must be one of ${METHODS.join(', ')}`);
  if (typeof width !== 'number' || !Number.isInteger(width) || width < 2 || width > 8) throw new Error('Width must be 2 to 8');
  const top = 2 ** width - 1;
  for (const [name, value] of [['dividend', dividend], ['divisor', divisor]] as const) {
    if (typeof value !== 'number' || !Number.isInteger(value) || value < 0 || value > top) {
      throw new Error(`${name} must be an integer from 0 to ${top} for ${width} bits`);
    }
  }
  if (divisor === 0) throw new Error('Divisor cannot be zero');
  const n = width;
  // Non-restoring division can step below -M and double it on the next shift, so A gets one more bit.
  const aWidth = method === 'restoring' ? n + 1 : n + 2;
  const state: Record<string, unknown> = {
    M: bits(divisor, n), A: '0'.repeat(aWidth), Q: bits(dividend, n), cycle: 0, quotient: null, remainder: null,
  };
  const steps: TraceStep[] = [];
  const add = (label: string, key: string, changed: string[], note?: string) => {
    const step: TraceStep = { index: steps.length, label, state: { ...state }, changed: [...changed], explanation_key: key };
    if (note) step.note = note;
    steps.push(step);
  };
  add(`Load Q = ${dividend} (dividend) and M = ${divisor} (divisor); clear A`, 'divide.start', [],
    method === 'restoring' ? undefined : 'A has one extra bit of headroom because the partial remainder can go below -M.');
  for (let cycle = 1; cycle <= n; cycle += 1) {
    state.cycle = cycle;
    const wasNegative = (state.A as string)[0] === '1';
    const aValue = signed(state.A as string);
    state.A = bits(aValue * 2 + Number((state.Q as string)[0]), aWidth);
    state.Q = (state.Q as string).slice(1) + '_';
    add(`Cycle ${cycle}: shift A and Q left`, 'divide.shift', ['A', 'Q', 'cycle']);
    let aAfter: number;
    if (method === 'nonrestoring' && wasNegative) {
      aAfter = signed(state.A as string) + divisor;
      state.A = bits(aAfter, aWidth);
      add(`Cycle ${cycle}: A was negative, so add M`, 'divide.add', ['A']);
    } else {
      aAfter = signed(state.A as string) - divisor;
      state.A = bits(aAfter, aWidth);
      add(`Cycle ${cycle}: subtract M from A`, 'divide.subtract', ['A']);
    }
    const q = state.Q as string;
    if (method === 'restoring') {
      if (aAfter < 0) {
        state.A = bits(aAfter + divisor, aWidth);
        state.Q = q.slice(0, -1) + '0';
        add(`Cycle ${cycle}: A is negative, so set q0 = 0 and restore A`, 'divide.restore', ['A', 'Q']);
      } else {
        state.Q = q.slice(0, -1) + '1';
        add(`Cycle ${cycle}: A is not negative, so set q0 = 1`, 'divide.quotient_bit', ['Q']);
      }
    } else {
      state.Q = q.slice(0, -1) + (aAfter >= 0 ? '1' : '0');
      add(`Cycle ${cycle}: A is ${aAfter >= 0 ? 'not negative, q0 = 1' : 'negative, q0 = 0'}`, 'divide.quotient_bit', ['Q']);
    }
  }
  if (method === 'nonrestoring' && (state.A as string)[0] === '1') {
    state.A = bits(signed(state.A as string) + divisor, aWidth);
    add('Final remainder is negative, so add M once more', 'divide.final_restore', ['A']);
  }
  state.quotient = parseInt(state.Q as string, 2);
  state.remainder = signed(state.A as string);
  add(`Quotient = ${state.quotient}, remainder = ${state.remainder}`, 'divide.result', ['quotient', 'remainder']);
  return { version: 1, domain: 'divide', steps };
}

export interface DivideSpec {
  dividend: number;
  divisor: number;
  width: number;
  method: DivideMethod;
}

export function checkDivide(spec: DivideSpec, answer: unknown): Verdict {
  const final = divideTrace(spec.dividend, spec.divisor, spec.method, spec.width).steps.at(-1)!.state;
  const given = answer as { quotient?: unknown; remainder?: unknown } | null;
  let quotient: number;
  let remainder: number;
  try {
    quotient = toInt(given?.quotient);
    remainder = toInt(given?.remainder);
  } catch {
    return verdict(false, 0, null, 'invalid_format');
  }
  const qOk = quotient === final.quotient;
  const rOk = remainder === final.remainder;
  if (qOk && rOk) return verdict(true, 1.0, null, null);
  const partial = (qOk ? 0.5 : 0) + (rOk ? 0.5 : 0);
  return verdict(false, partial, null, qOk ? 'remainder_wrong' : rOk ? 'quotient_wrong' : 'both_wrong');
}
