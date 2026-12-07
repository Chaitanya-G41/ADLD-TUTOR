/**
 * Domain: intarith, the browser twin of packages/engines-py/intarith.py.
 * Radix conversion and signed (two's complement) add and subtract. Not trusted for grading.
 */
import type { StepTrace, TraceStep, Verdict } from './trace';

const DIGITS = '0123456789ABCDEF';

function verdict(correct: boolean, partial: number, first: number | null, category: string | null): Verdict {
  return { correct, partial_credit: partial, first_wrong_position: first, error_category: correct ? null : category };
}

export function toBits(value: number, width: number): string {
  const modulus = 2 ** width;
  return ((((value % modulus) + modulus) % modulus)).toString(2).padStart(width, '0');
}

export function fromBits(bits: string): number {
  const value = parseInt(bits, 2);
  return bits[0] === '1' ? value - 2 ** bits.length : value;
}

export function signedAdd(a: number, b: number, width = 4): { bits: string; overflow: boolean } {
  if (!(width >= 2 && width <= 32)) throw new Error('Width must be 2\u201332');
  const limit = 2 ** (width - 1);
  if (!(a >= -limit && a < limit) || !(b >= -limit && b < limit)) throw new Error('Operand outside signed range');
  const raw = a + b;
  return { bits: toBits(raw, width), overflow: !(raw >= -limit && raw < limit) };
}

function checkSignedInputs(a: unknown, b: unknown, op: string, width: unknown): void {
  if (op !== 'add' && op !== 'sub') throw new Error("op must be 'add' or 'sub'");
  if (typeof width !== 'number' || !Number.isInteger(width) || width < 2 || width > 16) throw new Error('Width must be 2 to 16');
  const limit = 2 ** (width - 1);
  for (const [name, value] of [['a', a], ['b', b]] as const) {
    if (typeof value !== 'number' || !Number.isInteger(value) || value < -limit || value >= limit) {
      throw new Error(`${name} must be an integer from ${-limit} to ${limit - 1} for ${width} bits`);
    }
  }
}

export function signedArithTrace(a: number, b: number, op: 'add' | 'sub' = 'add', width = 4): StepTrace {
  checkSignedInputs(a, b, op, width);
  const aBits = toBits(a, width);
  const bBits = toBits(b, width);
  const state: Record<string, unknown> = {
    A: aBits, B: bBits, carry_in: 0, carries: '_'.repeat(width), sum: '_'.repeat(width),
    carry_out: null, overflow: null, result: null,
  };
  const steps: TraceStep[] = [];
  const addStep = (label: string, key: string, changed: string[], note?: string) => {
    const step: TraceStep = { index: steps.length, label, state: { ...state }, changed: [...changed], explanation_key: key };
    if (note) step.note = note;
    steps.push(step);
  };
  const verb = op === 'add' ? 'A + B' : 'A \u2212 B';
  addStep(`Write ${verb} in ${width}-bit two\u2019s complement`, 'intarith.operands', []);
  let carry = 0;
  const carries = (state.carries as string).split('');
  if (op === 'sub') {
    state.B = bBits.split('').map((c) => (c === '0' ? '1' : '0')).join('');
    addStep('Complement every bit of B', 'intarith.invert', ['B']);
    carry = 1;
    state.carry_in = 1;
    carries[width - 1] = '1';
    state.carries = carries.join('');
    addStep('Carry-in of 1 completes the two\u2019s complement', 'intarith.carry_in', ['carry_in', 'carries']);
  } else {
    carries[width - 1] = '0';
    state.carries = carries.join('');
  }
  const sums = (state.sum as string).split('');
  let intoMsb = 0;
  for (let i = 0; i < width; i += 1) {
    const pos = width - 1 - i;
    const x = Number((state.A as string)[pos]);
    const y = Number((state.B as string)[pos]);
    const total = x + y + carry;
    sums[pos] = String(total & 1);
    carry = total >> 1;
    if (i === width - 1) {
      intoMsb = Number(carries[pos]);
      state.carry_out = carry;
    } else {
      carries[pos - 1] = String(carry);
    }
    state.sum = sums.join('');
    state.carries = carries.join('');
    const changed = i < width - 1 ? ['sum', 'carries'] : ['sum', 'carry_out'];
    addStep(`Add bit ${i}: ${x} + ${y} + ${Number(carries[pos])} gives ${sums[pos]}, carry ${carry}`, 'intarith.add_bit', changed);
  }
  state.overflow = intoMsb !== state.carry_out;
  state.result = fromBits(state.sum as string);
  addStep('Overflow if the carry into the sign bit differs from the carry out of it', 'intarith.overflow',
    ['overflow', 'result'], op === 'sub' ? 'For subtraction, a carry out of 1 means no borrow.' : undefined);
  return { version: 1, domain: 'intarith', steps };
}

function parseDigits(text: unknown, base: number): string {
  const cleaned = String(text).trim().toUpperCase();
  if (!cleaned || !/^[0-9A-F]+$/.test(cleaned) || [...cleaned].some((c) => DIGITS.indexOf(c) >= base)) {
    throw new Error(`"${String(text)}" is not a valid base-${base} number`);
  }
  return cleaned;
}

export function radixTrace(value: string, fromBase: number, toBase: number): StepTrace {
  for (const [name, base] of [['from_base', fromBase], ['to_base', toBase]] as const) {
    if (typeof base !== 'number' || !Number.isInteger(base) || base < 2 || base > 16) {
      throw new Error(`${name} must be an integer from 2 to 16`);
    }
  }
  const digits = parseDigits(value, fromBase);
  if (digits.length > 40) throw new Error('Value is too long (40 digits at most)');
  let big = 0n;
  for (const c of digits) big = big * BigInt(fromBase) + BigInt(DIGITS.indexOf(c));
  if (big > BigInt(Number.MAX_SAFE_INTEGER)) throw new Error('Value is too large (at most 2^53 - 1)');
  const number = Number(big);
  const state: Record<string, unknown> = { decimal: number, quotient: number, remainder: null, digits: '', result: null };
  const steps: TraceStep[] = [];
  const addStep = (label: string, key: string, changed: string[]) => {
    steps.push({ index: steps.length, label, state: { ...state }, changed: [...changed], explanation_key: key });
  };
  addStep(`${digits} in base ${fromBase} is ${number} in decimal`, 'intarith.read_digits', []);
  let quotient = number;
  let collected = '';
  for (;;) {
    const remainder = quotient % toBase;
    quotient = Math.floor(quotient / toBase);
    collected = DIGITS[remainder] + collected;
    state.quotient = quotient;
    state.remainder = DIGITS[remainder];
    state.digits = collected;
    addStep(`Divide by ${toBase}: quotient ${quotient}, remainder ${DIGITS[remainder]}`, 'intarith.divide',
      ['quotient', 'remainder', 'digits']);
    if (quotient === 0) break;
  }
  state.result = collected;
  addStep(`Read the remainders from last to first: ${collected}`, 'intarith.result', ['result']);
  return { version: 1, domain: 'intarith', steps };
}

export type IntarithSpec =
  | { kind: 'signed_arith'; a: number; b: number; op: 'add' | 'sub'; width: number }
  | { kind: 'radix'; value: string; from_base: number; to_base: number };

export function checkIntarith(spec: IntarithSpec, answer: unknown): Verdict {
  if (spec.kind === 'signed_arith') return checkSigned(spec, answer);
  if (spec.kind === 'radix') return checkRadix(spec, answer);
  throw new Error("spec.kind must be 'signed_arith' or 'radix'");
}

function checkSigned(spec: Extract<IntarithSpec, { kind: 'signed_arith' }>, answer: unknown): Verdict {
  const width = spec.width;
  const final = signedArithTrace(spec.a, spec.b, spec.op, width).steps.at(-1)!.state;
  const given = answer as { bits?: unknown; overflow?: unknown } | null;
  const bits = typeof given?.bits === 'string' || typeof given?.bits === 'number' ? String(given.bits).replace(/\s+/g, '') : null;
  const flag = given?.overflow;
  if (bits === null || !new RegExp(`^[01]{${width}}$`).test(bits) || typeof flag !== 'boolean') {
    return verdict(false, 0, null, 'invalid_format');
  }
  const sum = final.sum as string;
  const bitsOk = bits === sum;
  const flagOk = flag === final.overflow;
  if (bitsOk && flagOk) return verdict(true, 1.0, null, null);
  const matching = [...Array(width).keys()].filter((i) => bits[i] === sum[i]).length / width;
  const firstWrong = [...Array(width).keys()].find((i) => bits[i] !== sum[i]);
  const partial = 0.5 * matching + (flagOk ? 0.5 : 0);
  if (!bitsOk) return verdict(false, partial, firstWrong ?? null, 'wrong_bits');
  return verdict(false, partial, null, final.overflow ? 'overflow_missed' : 'overflow_false_alarm');
}

function checkRadix(spec: Extract<IntarithSpec, { kind: 'radix' }>, answer: unknown): Verdict {
  const expected = radixTrace(spec.value, spec.from_base, spec.to_base).steps.at(-1)!.state.result as string;
  let given: string;
  try {
    given = parseDigits(answer, spec.to_base).replace(/^0+/, '') || '0';
  } catch {
    return verdict(false, 0, null, 'invalid_format');
  }
  if (given === expected) return verdict(true, 1.0, null, null);
  const shortest = Math.min(given.length, expected.length);
  let wrong = shortest;
  for (let i = 0; i < shortest; i += 1) {
    if (given[i] !== expected[i]) {
      wrong = i;
      break;
    }
  }
  if (given === [...expected].reverse().join('')) return verdict(false, 0.5, wrong, 'digits_reversed');
  return verdict(false, 0.0, wrong, 'wrong_digits');
}
