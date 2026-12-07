/**
 * Domain: multiply, the browser twin of packages/engines-py/multiply.py.
 * Unsigned shift-and-add, signed Booth (radix 2) and bit-pair (radix 4) recoding. Not trusted for grading.
 */
import type { StepTrace, TraceStep, Verdict } from './trace';

export type MultiplyMethod = 'unsigned' | 'booth' | 'bitpair';
const METHODS: MultiplyMethod[] = ['unsigned', 'booth', 'bitpair'];
// (multiplier bit i+1, bit i, bit i-1) -> digit
const BITPAIR_DIGIT: Record<string, number> = {
  '000': 0, '001': 1, '010': 1, '011': 2, '100': -2, '101': -1, '110': -1, '111': 0,
};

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

function validate(multiplicand: unknown, multiplier: unknown, method: string, width: unknown): void {
  if (!METHODS.includes(method as MultiplyMethod)) throw new Error(`method must be one of ${METHODS.join(', ')}`);
  if (typeof width !== 'number' || !Number.isInteger(width) || width < 2 || width > 8) throw new Error('Width must be 2 to 8');
  if (method === 'bitpair' && width % 2) throw new Error('Bit-pair recoding needs an even width');
  const [low, high] = method === 'unsigned' ? [0, 2 ** width - 1] : [-(2 ** (width - 1)), 2 ** (width - 1) - 1];
  for (const [name, value] of [['multiplicand', multiplicand], ['multiplier', multiplier]] as const) {
    if (typeof value !== 'number' || !Number.isInteger(value) || value < low || value > high) {
      throw new Error(`${name} must be an integer from ${low} to ${high} for ${method} with ${width} bits`);
    }
  }
}

class Recorder {
  state: Record<string, unknown>;
  steps: TraceStep[] = [];
  constructor(state: Record<string, unknown>) {
    this.state = state;
  }
  add(label: string, key: string, changed: string[], note?: string): void {
    const step: TraceStep = { index: this.steps.length, label, state: { ...this.state }, changed: [...changed], explanation_key: key };
    if (note) step.note = note;
    this.steps.push(step);
  }
}

export function multiplyTrace(multiplicand: number, multiplier: number, method: MultiplyMethod = 'booth', width = 4): StepTrace {
  validate(multiplicand, multiplier, method, width);
  const build = { unsigned, booth, bitpair }[method];
  return { version: 1, domain: 'multiply', steps: build(multiplicand, multiplier, width) };
}

function unsigned(multiplicand: number, multiplier: number, n: number): TraceStep[] {
  const s = new Recorder({ M: bits(multiplicand, n), C: '0', A: '0'.repeat(n), Q: bits(multiplier, n), cycle: 0, product: null });
  s.add(`Load M = ${multiplicand} and Q = ${multiplier}; clear C and A`, 'multiply.start', []);
  for (let cycle = 1; cycle <= n; cycle += 1) {
    s.state.cycle = cycle;
    if ((s.state.Q as string).endsWith('1')) {
      const total = parseInt(s.state.A as string, 2) + multiplicand;
      s.state.C = String(Math.floor(total / 2 ** n));
      s.state.A = bits(total, n);
      s.add(`Cycle ${cycle}: Q0 is 1, so add M to A`, 'multiply.unsigned.add', ['C', 'A', 'cycle']);
    } else {
      s.add(`Cycle ${cycle}: Q0 is 0, so no add`, 'multiply.unsigned.skip', ['cycle']);
    }
    const whole = String(s.state.C) + String(s.state.A) + String(s.state.Q);
    const shifted = '0' + whole.slice(0, -1);
    s.state.C = shifted[0];
    s.state.A = shifted.slice(1, n + 1);
    s.state.Q = shifted.slice(n + 1);
    s.add(`Cycle ${cycle}: shift C, A, Q right`, 'multiply.shift', ['C', 'A', 'Q']);
  }
  s.state.product = parseInt(String(s.state.A) + String(s.state.Q), 2);
  s.add(`Product = A:Q = ${s.state.product}`, 'multiply.product', ['product']);
  return s.steps;
}

function booth(multiplicand: number, multiplier: number, n: number): TraceStep[] {
  const s = new Recorder({ M: bits(multiplicand, n), A: '0'.repeat(n), Q: bits(multiplier, n), Q_1: '0', cycle: 0, product: null });
  s.add(`Load M = ${multiplicand} and Q = ${multiplier}; clear A and Q-1`, 'multiply.start', []);
  for (let cycle = 1; cycle <= n; cycle += 1) {
    s.state.cycle = cycle;
    const q = s.state.Q as string;
    const pair = q.slice(-1) + String(s.state.Q_1);
    const aValue = signed(s.state.A as string);
    let extended = aValue;
    let key = 'multiply.booth.skip';
    let what = 'no add or subtract';
    if (pair === '01') {
      extended = aValue + multiplicand;
      key = 'multiply.booth.add';
      what = 'add M to A';
    } else if (pair === '10') {
      extended = aValue - multiplicand;
      key = 'multiply.booth.subtract';
      what = 'subtract M from A';
    }
    let ext = bits(extended, n + 1);
    if (pair === '01' || pair === '10') {
      s.state.A = ext;
      s.add(`Cycle ${cycle}: Q0 Q-1 = ${pair}, ${what}`, key, ['A', 'cycle'],
        'A is shown with one extra sign bit here so the result cannot overflow.');
    } else {
      s.add(`Cycle ${cycle}: Q0 Q-1 = ${pair}, ${what}`, key, ['cycle']);
      ext = (s.state.A as string)[0] + (s.state.A as string);
    }
    s.state.A = ext.slice(0, n);
    s.state.Q = ext[n] + q.slice(0, -1);
    s.state.Q_1 = q.slice(-1);
    s.add(`Cycle ${cycle}: arithmetic shift right A, Q, Q-1`, 'multiply.shift', ['A', 'Q', 'Q_1']);
  }
  s.state.product = signed(String(s.state.A) + String(s.state.Q));
  s.add(`Product = A:Q = ${s.state.product}`, 'multiply.product', ['product']);
  return s.steps;
}

function bitpair(multiplicand: number, multiplier: number, n: number): TraceStep[] {
  const qBits = bits(multiplier, n);
  const s = new Recorder({ M: bits(multiplicand, n), Q: qBits, recoded: null, partial: null, P: '0'.repeat(2 * n), product: null });
  s.add(`Load M = ${multiplicand} and Q = ${multiplier}; clear the running total`, 'multiply.start', []);
  const digits: number[] = [];
  for (let pair = 0; pair < n / 2; pair += 1) {
    const lsb = 2 * pair; // multiplier bit numbers: lsb + 1, lsb, lsb - 1 (bit -1 is 0)
    const high = qBits[n - 1 - (lsb + 1)];
    const mid = qBits[n - 1 - lsb];
    const low = lsb > 0 ? qBits[n - lsb] : '0';
    digits.push(BITPAIR_DIGIT[high + mid + low]);
  }
  s.state.recoded = digits;
  s.add('Recode the multiplier into radix-4 digits, least significant pair first', 'multiply.bitpair.recode', ['recoded']);
  let total = 0;
  digits.forEach((digit, pair) => {
    const partial = digit * multiplicand * 4 ** pair;
    total += partial;
    s.state.partial = bits(partial, 2 * n);
    s.state.P = bits(total, 2 * n);
    s.add(`Pair ${pair}: digit ${digit >= 0 ? '+' : ''}${digit} \u00d7 M, shifted left ${2 * pair}`, 'multiply.bitpair.partial', ['partial', 'P']);
  });
  s.state.product = signed(s.state.P as string);
  s.add(`Product = ${s.state.product}`, 'multiply.product', ['product']);
  return s.steps;
}

export interface MultiplySpec {
  method: MultiplyMethod;
  multiplicand: number;
  multiplier: number;
  width: number;
}

export function checkMultiply(spec: MultiplySpec, answer: unknown): Verdict {
  const expected = multiplyTrace(spec.multiplicand, spec.multiplier, spec.method, spec.width).steps.at(-1)!.state.product as number;
  let given: number;
  try {
    given = toInt(answer);
  } catch {
    return verdict(false, 0, null, 'invalid_format');
  }
  if (given === expected) return verdict(true, 1.0, null, null);
  if (expected !== 0 && given === -expected) return verdict(false, 0.0, null, 'sign_error');
  if (expected !== 0 && (given === expected * 2 || given === expected * 4 || (expected % 2 === 0 && given === Math.floor(expected / 2)))) {
    return verdict(false, 0.0, null, 'shift_error');
  }
  return verdict(false, 0.0, null, 'wrong_product');
}
