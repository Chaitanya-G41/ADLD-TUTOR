/**
 * Domain: ieee754, the browser twin of packages/engines-py/ieee754.py.
 * IEEE 754 single precision, decimal to bits and bits to decimal, in exact integer (BigInt) arithmetic.
 * Rounding is round-to-nearest, ties to even. Not trusted for grading.
 */
import type { StepTrace, TraceStep, Verdict } from './trace';

const QNAN = '01111111110000000000000000000000';
const NUMBER = /^([+-]?)(\d+\.?\d*|\.\d+)(?:[eE]([+-]?\d+))?$/;

function verdict(correct: boolean, partial: number, first: number | null, category: string | null): Verdict {
  return { correct, partial_credit: partial, first_wrong_position: first, error_category: correct ? null : category };
}

type Parsed = { sign: 0 | 1; num: bigint | 'inf' | 'nan'; den: bigint };

export function parseDecimal(text: unknown): Parsed {
  const cleaned = String(text).trim().toLowerCase();
  if (cleaned.length > 200) throw new Error('Value is too long');
  if (['inf', '+inf', 'infinity', '+infinity'].includes(cleaned)) return { sign: 0, num: 'inf', den: 1n };
  if (['-inf', '-infinity'].includes(cleaned)) return { sign: 1, num: 'inf', den: 1n };
  if (['nan', '+nan', '-nan'].includes(cleaned)) return { sign: 0, num: 'nan', den: 1n };
  const match = NUMBER.exec(cleaned);
  if (!match) throw new Error(`"${String(text)}" is not a decimal number`);
  const [, sign, mantissa, exponent] = match;
  const [whole, fraction = ''] = mantissa.split('.');
  const exp10 = Number(exponent ?? 0);
  if (Math.abs(exp10) > 400) throw new Error('Exponent is out of range');
  let num = BigInt(whole + fraction);
  let den = 10n ** BigInt(fraction.length);
  if (exp10 >= 0) num *= 10n ** BigInt(exp10);
  else den *= 10n ** BigInt(-exp10);
  return { sign: sign === '-' ? 1 : 0, num, den };
}

function roundHalfEven(numerator: bigint, denominator: bigint): [bigint, string] {
  const quotient = numerator / denominator;
  const remainder = numerator % denominator;
  const twice = 2n * remainder;
  if (twice < denominator) return [quotient, remainder === 0n ? 'exact' : 'down'];
  if (twice > denominator) return [quotient + 1n, 'up'];
  return quotient % 2n === 0n ? [quotient, 'tie_down'] : [quotient + 1n, 'tie_up'];
}

const bitLength = (n: bigint) => n.toString(2).length;

/** Largest E with 2**E <= numerator/denominator. */
function binaryExponent(numerator: bigint, denominator: bigint): number {
  const e = bitLength(numerator) - bitLength(denominator);
  const [left, right] = e < 0 ? [numerator << BigInt(-e), denominator] : [numerator, denominator << BigInt(e)];
  return left < right ? e - 1 : e;
}

const pad = (value: bigint | number, width: number, radix = 2) => value.toString(radix).padStart(width, '0');

export function ieee754EncodeTrace(value: string): StepTrace {
  const { sign, num, den } = parseDecimal(value);
  const state: Record<string, unknown> = {
    input: String(value).trim(), sign: null, exponent: null, significand: null, rounding: null,
    biased_exponent: null, mantissa: null, bits: null, hex: null,
  };
  const steps: TraceStep[] = [];
  const add = (label: string, key: string, changed: string[], note?: string) => {
    const step: TraceStep = { index: steps.length, label, state: { ...state }, changed: [...changed], explanation_key: key };
    if (note) step.note = note;
    steps.push(step);
  };
  const assemble = (expField: number, mantissa: bigint) => {
    state.biased_exponent = expField;
    state.mantissa = pad(mantissa, 23);
    state.bits = `${sign}${pad(expField, 8)}${pad(mantissa, 23)}`;
    state.hex = pad(parseInt(state.bits as string, 2), 8, 16).toUpperCase();
  };
  const done = () => ({ version: 1 as const, domain: 'ieee754', steps });

  add(`Value to encode: ${state.input}`, 'ieee754.input', []);
  if (num === 'nan') {
    state.sign = 0;
    add('NaN is not negative or positive; the sign bit is 0', 'ieee754.sign', ['sign']);
    state.biased_exponent = 255;
    state.mantissa = QNAN.slice(9);
    state.bits = QNAN;
    state.hex = pad(parseInt(QNAN, 2), 8, 16).toUpperCase();
    add('NaN: exponent all ones and a non-zero mantissa', 'ieee754.special', ['biased_exponent', 'mantissa', 'bits', 'hex']);
    return done();
  }
  state.sign = sign;
  add(`Sign bit = ${sign} (${sign ? 'negative' : 'positive'})`, 'ieee754.sign', ['sign']);
  if (num === 'inf') {
    assemble(255, 0n);
    add('Infinity: exponent all ones and mantissa all zeros', 'ieee754.special', ['biased_exponent', 'mantissa', 'bits', 'hex']);
    return done();
  }
  if (num === 0n) {
    assemble(0, 0n);
    add('Zero: exponent and mantissa are all zeros', 'ieee754.zero', ['biased_exponent', 'mantissa', 'bits', 'hex']);
    return done();
  }

  let e = binaryExponent(num, den);
  if (e >= -126) {
    state.exponent = e;
    add(`Normalise: the magnitude is 1.fraction \u00d7 2^${e}`, 'ieee754.normalise', ['exponent']);
    const shift = 23 - e;
    let [q, how] = shift >= 0 ? roundHalfEven(num << BigInt(shift), den) : roundHalfEven(num, den << BigInt(-shift));
    if (q === 1n << 24n) {
      q = 1n << 23n;
      e += 1;
      state.exponent = e;
    }
    state.significand = '1.' + pad(q - (1n << 23n), 23);
    state.rounding = how;
    add(`Round to 24 significant bits (${how.replace('_', ' ')})`, 'ieee754.round', ['significand', 'rounding', 'exponent']);
    if (e > 127) {
      assemble(255, 0n);
      add('The exponent is too large for single precision, so the result is infinity', 'ieee754.special',
        ['biased_exponent', 'mantissa', 'bits', 'hex']);
      return done();
    }
    state.biased_exponent = e + 127;
    add(`Add the bias: ${e} + 127 = ${e + 127}`, 'ieee754.bias', ['biased_exponent']);
    assemble(e + 127, q - (1n << 23n));
    add('Join sign, exponent and mantissa', 'ieee754.assemble', ['mantissa', 'bits', 'hex']);
  } else {
    state.exponent = -126;
    const [q, how] = roundHalfEven(num << 149n, den);
    state.significand = q < 1n << 23n ? '0.' + pad(q, 23) : '1.' + '0'.repeat(23);
    state.rounding = how;
    add(`Below 2^-126, so the exponent field is 0 and the mantissa has no hidden 1 (${how.replace('_', ' ')})`,
      'ieee754.subnormal', ['exponent', 'significand', 'rounding']);
    assemble(Number(q >> 23n), q & ((1n << 23n) - 1n));
    add('Join sign, exponent and mantissa', 'ieee754.assemble', ['biased_exponent', 'mantissa', 'bits', 'hex']);
  }
  return done();
}

/** Accept 32 binary digits or 8 hex digits (optional 0x) and return the 32-bit string. */
export function normalizeBits(text: unknown): string {
  let cleaned = String(text).replace(/[\s_]+/g, '').toLowerCase();
  if (cleaned.startsWith('0x')) {
    cleaned = cleaned.slice(2);
    if (!/^[0-9a-f]{8}$/.test(cleaned)) throw new Error('Expected 8 hex digits');
    return pad(parseInt(cleaned, 16), 32);
  }
  if (/^[01]{32}$/.test(cleaned)) return cleaned;
  if (/^[0-9a-f]{8}$/.test(cleaned)) return pad(parseInt(cleaned, 16), 32);
  throw new Error('Expected 32 binary digits or 8 hex digits');
}

/** Exact decimal text for (-1)^sign * mantissa * 2^exp2. */
export function exactDecimal(sign: number, mantissa: bigint, exp2: number): string {
  if (mantissa === 0n) return sign ? '-0' : '0';
  let text: string;
  if (exp2 >= 0) {
    text = (mantissa << BigInt(exp2)).toString();
  } else {
    const k = -exp2;
    const digits = (mantissa * 5n ** BigInt(k)).toString().padStart(k + 1, '0');
    const whole = digits.slice(0, -k);
    const frac = digits.slice(-k).replace(/0+$/, '');
    text = whole + (frac ? '.' + frac : '');
  }
  return (sign ? '-' : '') + text;
}

export function ieee754DecodeTrace(input: string): StepTrace {
  const word = normalizeBits(input);
  const sign = Number(word[0]);
  const expBits = word.slice(1, 9);
  const manBits = word.slice(9);
  const expField = parseInt(expBits, 2);
  const man = BigInt('0b' + manBits);
  const state: Record<string, unknown> = {
    bits: word, sign: null, exponent_bits: null, mantissa_bits: null, category: null,
    exponent: null, significand: null, value: null,
  };
  const steps: TraceStep[] = [];
  const add = (label: string, key: string, changed: string[]) => {
    steps.push({ index: steps.length, label, state: { ...state }, changed: [...changed], explanation_key: key });
  };
  add(`Bit pattern: ${word}`, 'ieee754.input', []);
  state.sign = sign;
  state.exponent_bits = expBits;
  state.mantissa_bits = manBits;
  add(`Split into sign ${sign}, exponent ${expBits}, mantissa ${manBits}`, 'ieee754.split', ['sign', 'exponent_bits', 'mantissa_bits']);
  let category: string;
  if (expField === 255) category = man === 0n ? 'infinity' : 'nan';
  else if (expField === 0) category = man === 0n ? 'zero' : 'subnormal';
  else category = 'normal';
  state.category = category;
  add(`This is ${category !== 'infinity' ? 'a ' : ''}${category}`, 'ieee754.classify', ['category']);
  if (category === 'nan') {
    state.value = 'NaN';
    add('Not a number', 'ieee754.value', ['value']);
  } else if (category === 'infinity') {
    state.value = sign ? '-Infinity' : 'Infinity';
    add(`Value is ${state.value}`, 'ieee754.value', ['value']);
  } else if (category === 'zero') {
    state.value = exactDecimal(sign, 0n, 0);
    add(`Value is ${state.value}`, 'ieee754.value', ['value']);
  } else {
    const e = category === 'normal' ? expField - 127 : -126;
    state.exponent = e;
    add(category === 'normal' ? `Exponent: ${expField} - 127 = ${e}` : 'Subnormal: the exponent is fixed at -126', 'ieee754.unbias', ['exponent']);
    const lead = category === 'normal' ? 1n : 0n;
    state.significand = `${lead}.${manBits}`;
    add(`Significand: ${lead}.${manBits}`, 'ieee754.hidden_bit', ['significand']);
    state.value = exactDecimal(sign, (lead << 23n) | man, e - 23);
    add(`Value = significand \u00d7 2^${e} = ${state.value}`, 'ieee754.value', ['value']);
  }
  return { version: 1, domain: 'ieee754', steps };
}

export type Ieee754Spec = { kind: 'encode'; value: string } | { kind: 'decode'; bits: string };

export function checkIeee754(spec: Ieee754Spec, answer: unknown): Verdict {
  if (spec.kind === 'encode') {
    const expected = ieee754EncodeTrace(spec.value).steps.at(-1)!.state.bits as string;
    let given: string;
    try {
      given = normalizeBits(answer);
    } catch {
      return verdict(false, 0, null, 'invalid_format');
    }
    if (given === expected) return verdict(true, 1.0, null, null);
    let first = 0;
    while (given[first] === expected[first]) first += 1;
    const fields: [string, string][] = [[given[0], expected[0]], [given.slice(1, 9), expected.slice(1, 9)], [given.slice(9), expected.slice(9)]];
    const partial = fields.filter(([g, e]) => g === e).length / 3;
    let category: string;
    if (given[0] !== expected[0]) {
      category = 'sign_wrong';
    } else if (given.slice(1, 9) !== expected.slice(1, 9)) {
      const diff = Math.abs(parseInt(given.slice(1, 9), 2) - parseInt(expected.slice(1, 9), 2));
      category = diff === 126 || diff === 127 || diff === 128 ? 'bias_error' : 'exponent_wrong';
    } else {
      const diff = Math.abs(parseInt(given.slice(9), 2) - parseInt(expected.slice(9), 2));
      category = diff === 1 ? 'rounding_error' : 'mantissa_wrong';
    }
    return verdict(false, partial, first, category);
  }
  if (spec.kind === 'decode') {
    const expected = ieee754DecodeTrace(spec.bits).steps.at(-1)!.state.value as string;
    let same: boolean;
    try {
      same = sameValue(expected, String(answer).trim());
    } catch {
      return verdict(false, 0, null, 'invalid_format');
    }
    return verdict(same, same ? 1 : 0, null, 'value_wrong');
  }
  throw new Error("spec.kind must be 'encode' or 'decode'");
}

function sameValue(expected: string, text: string): boolean {
  const words: Record<string, string> = {
    nan: 'NaN', inf: 'Infinity', '+inf': 'Infinity', infinity: 'Infinity', '-inf': '-Infinity', '-infinity': '-Infinity',
  };
  if (['NaN', 'Infinity', '-Infinity'].includes(expected)) return words[text.toLowerCase()] === expected;
  const e = parseDecimal(expected);
  const a = parseDecimal(text);
  if (typeof a.num === 'string' || typeof e.num === 'string') return false;
  return e.num * a.den === a.num * e.den && ((e.num === 0n && a.num === 0n) || e.sign === a.sign);
}
