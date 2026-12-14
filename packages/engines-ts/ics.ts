/**
 * Domain: ics — browser twin of packages/engines-py/ics.py.
 * Deterministic behavioural models for 17 TTL 74xx DIP chips.
 * Not trusted for grading; the Python engine is authoritative.
 */
import type { StepTrace, Verdict } from './trace';

const CHIP_IDS = [
  '7400', '7402', '7404', '7408', '7410', '7411', '7420', '7421',
  '7432', '7486', '7476', '7483', '74153', '74139', '7447', '74147', '74192',
] as const;

type ChipId = typeof CHIP_IDS[number];
type PinInputs = Record<string | number, 0 | 1 | null>;

interface ModelResult {
  outputs: Record<string, 0 | 1>;
  warnings: string[];
}

function verdict(correct: boolean, partial: number, first: number | null, category: string | null): Verdict {
  return { correct, partial_credit: partial, first_wrong_position: first, error_category: correct ? null : category };
}

function get(pins: PinInputs, pin: number | string): 0 | 1 | null {
  if (pin in pins) return pins[pin] as 0 | 1 | null;
  if (String(pin) in pins) return pins[String(pin)] as 0 | 1 | null;
  return null;
}

function resolve(val: 0 | 1 | null, pinName: string | number, warnings: string[], floatAs: 0 | 1 = 1): 0 | 1 {
  if (val === null) {
    warnings.push(`floating_input:${pinName}`);
    return floatAs;
  }
  return val;
}

function unpower(): ModelResult {
  return { outputs: {}, warnings: [] };
}

// ---------------------------------------------------------------------------
// 7400 Quad 2-input NAND
// ---------------------------------------------------------------------------
function model7400(pins: PinInputs, powered: boolean): ModelResult {
  if (!powered) return unpower();
  const warnings: string[] = [];
  const gates: [number, number, number][] = [[1, 2, 3], [4, 5, 6], [9, 10, 8], [12, 13, 11]];
  const outputs: Record<string, 0 | 1> = {};
  for (const [a, b, y] of gates) {
    const av = resolve(get(pins, a), String(a), warnings);
    const bv = resolve(get(pins, b), String(b), warnings);
    outputs[String(y)] = (av && bv) ? 0 : 1;
  }
  return { outputs, warnings };
}

// ---------------------------------------------------------------------------
// 7402 Quad 2-input NOR
// ---------------------------------------------------------------------------
function model7402(pins: PinInputs, powered: boolean): ModelResult {
  if (!powered) return unpower();
  const warnings: string[] = [];
  const gates: [number, number, number][] = [[2, 3, 1], [5, 6, 4], [8, 9, 10], [11, 12, 13]];
  const outputs: Record<string, 0 | 1> = {};
  for (const [a, b, y] of gates) {
    const av = resolve(get(pins, a), String(a), warnings);
    const bv = resolve(get(pins, b), String(b), warnings);
    outputs[String(y)] = (av || bv) ? 0 : 1;
  }
  return { outputs, warnings };
}

// ---------------------------------------------------------------------------
// 7404 Hex inverter
// ---------------------------------------------------------------------------
function model7404(pins: PinInputs, powered: boolean): ModelResult {
  if (!powered) return unpower();
  const warnings: string[] = [];
  const gates: [number, number][] = [[1, 2], [3, 4], [5, 6], [9, 8], [11, 10], [13, 12]];
  const outputs: Record<string, 0 | 1> = {};
  for (const [a, y] of gates) {
    const av = resolve(get(pins, a), String(a), warnings);
    outputs[String(y)] = av ? 0 : 1;
  }
  return { outputs, warnings };
}

// ---------------------------------------------------------------------------
// 7408 Quad 2-input AND
// ---------------------------------------------------------------------------
function model7408(pins: PinInputs, powered: boolean): ModelResult {
  if (!powered) return unpower();
  const warnings: string[] = [];
  const gates: [number, number, number][] = [[1, 2, 3], [4, 5, 6], [9, 10, 8], [12, 13, 11]];
  const outputs: Record<string, 0 | 1> = {};
  for (const [a, b, y] of gates) {
    const av = resolve(get(pins, a), String(a), warnings);
    const bv = resolve(get(pins, b), String(b), warnings);
    outputs[String(y)] = (av && bv) ? 1 : 0;
  }
  return { outputs, warnings };
}

// ---------------------------------------------------------------------------
// 7410 Triple 3-input NAND
// ---------------------------------------------------------------------------
function model7410(pins: PinInputs, powered: boolean): ModelResult {
  if (!powered) return unpower();
  const warnings: string[] = [];
  const gates: [number, number, number, number][] = [[1, 2, 12, 13], [3, 4, 5, 6], [9, 10, 11, 8]];
  const outputs: Record<string, 0 | 1> = {};
  for (const [a, b, c, y] of gates) {
    const av = resolve(get(pins, a), String(a), warnings);
    const bv = resolve(get(pins, b), String(b), warnings);
    const cv = resolve(get(pins, c), String(c), warnings);
    outputs[String(y)] = (av && bv && cv) ? 0 : 1;
  }
  return { outputs, warnings };
}

// ---------------------------------------------------------------------------
// 7411 Triple 3-input AND
// ---------------------------------------------------------------------------
function model7411(pins: PinInputs, powered: boolean): ModelResult {
  if (!powered) return unpower();
  const warnings: string[] = [];
  const gates: [number, number, number, number][] = [[1, 2, 12, 13], [3, 4, 5, 6], [9, 10, 11, 8]];
  const outputs: Record<string, 0 | 1> = {};
  for (const [a, b, c, y] of gates) {
    const av = resolve(get(pins, a), String(a), warnings);
    const bv = resolve(get(pins, b), String(b), warnings);
    const cv = resolve(get(pins, c), String(c), warnings);
    outputs[String(y)] = (av && bv && cv) ? 1 : 0;
  }
  return { outputs, warnings };
}

// ---------------------------------------------------------------------------
// 7420 Dual 4-input NAND
// ---------------------------------------------------------------------------
function model7420(pins: PinInputs, powered: boolean): ModelResult {
  if (!powered) return unpower();
  const warnings: string[] = [];
  const gates: [number, number, number, number, number][] = [[1, 2, 4, 5, 6], [9, 10, 12, 13, 8]];
  const outputs: Record<string, 0 | 1> = {};
  for (const [a, b, c, d, y] of gates) {
    const av = resolve(get(pins, a), String(a), warnings);
    const bv = resolve(get(pins, b), String(b), warnings);
    const cv = resolve(get(pins, c), String(c), warnings);
    const dv = resolve(get(pins, d), String(d), warnings);
    outputs[String(y)] = (av && bv && cv && dv) ? 0 : 1;
  }
  return { outputs, warnings };
}

// ---------------------------------------------------------------------------
// 7421 Dual 4-input AND
// ---------------------------------------------------------------------------
function model7421(pins: PinInputs, powered: boolean): ModelResult {
  if (!powered) return unpower();
  const warnings: string[] = [];
  const gates: [number, number, number, number, number][] = [[1, 2, 4, 5, 6], [9, 10, 12, 13, 8]];
  const outputs: Record<string, 0 | 1> = {};
  for (const [a, b, c, d, y] of gates) {
    const av = resolve(get(pins, a), String(a), warnings);
    const bv = resolve(get(pins, b), String(b), warnings);
    const cv = resolve(get(pins, c), String(c), warnings);
    const dv = resolve(get(pins, d), String(d), warnings);
    outputs[String(y)] = (av && bv && cv && dv) ? 1 : 0;
  }
  return { outputs, warnings };
}

// ---------------------------------------------------------------------------
// 7432 Quad 2-input OR
// ---------------------------------------------------------------------------
function model7432(pins: PinInputs, powered: boolean): ModelResult {
  if (!powered) return unpower();
  const warnings: string[] = [];
  const gates: [number, number, number][] = [[1, 2, 3], [4, 5, 6], [9, 10, 8], [12, 13, 11]];
  const outputs: Record<string, 0 | 1> = {};
  for (const [a, b, y] of gates) {
    const av = resolve(get(pins, a), String(a), warnings);
    const bv = resolve(get(pins, b), String(b), warnings);
    outputs[String(y)] = (av || bv) ? 1 : 0;
  }
  return { outputs, warnings };
}

// ---------------------------------------------------------------------------
// 7486 Quad 2-input XOR
// ---------------------------------------------------------------------------
function model7486(pins: PinInputs, powered: boolean): ModelResult {
  if (!powered) return unpower();
  const warnings: string[] = [];
  const gates: [number, number, number][] = [[1, 2, 3], [4, 5, 6], [9, 10, 8], [12, 13, 11]];
  const outputs: Record<string, 0 | 1> = {};
  for (const [a, b, y] of gates) {
    const av = resolve(get(pins, a), String(a), warnings);
    const bv = resolve(get(pins, b), String(b), warnings);
    outputs[String(y)] = (av ^ bv) ? 1 : 0;
  }
  return { outputs, warnings };
}

// ---------------------------------------------------------------------------
// 7476 Dual JK master-slave FF
// ---------------------------------------------------------------------------
function model7476(pins: PinInputs, powered: boolean): ModelResult {
  if (!powered) return unpower();
  const warnings: string[] = [];

  function ff(clkPin: number, jPin: number, kPin: number, prePin: number, clrPin: number, qPrevKey: string): [0 | 1, 0 | 1] {
    const clk = resolve(get(pins, clkPin), String(clkPin), warnings);
    const j   = resolve(get(pins, jPin),   String(jPin),   warnings);
    const k   = resolve(get(pins, kPin),   String(kPin),   warnings);
    const pre = resolve(get(pins, prePin), String(prePin), warnings);
    const clr = resolve(get(pins, clrPin), String(clrPin), warnings);
    let q: 0 | 1 = (get(pins, qPrevKey) as 0 | 1 | null) ?? 0;

    if (pre === 0 && clr === 0) return [1, 1]; // forbidden
    if (pre === 0) return [1, 0];
    if (clr === 0) return [0, 1];

    if (clk) {
      if (j === 1 && k === 1) q = q === 1 ? 0 : 1;
      else if (j === 1) q = 1;
      else if (k === 1) q = 0;
    }
    return [q, q === 1 ? 0 : 1];
  }

  const [q1, qn1] = ff(2, 4, 3, 5, 1, '1Q_prev');
  const [q2, qn2] = ff(10, 12, 11, 13, 9, '2Q_prev');
  const outputs: Record<string, 0 | 1> = { '6': q1, '7': qn1, '14': q2, '15': qn2 };
  return { outputs, warnings };
}

// ---------------------------------------------------------------------------
// 7483 4-bit full adder
// ---------------------------------------------------------------------------
function model7483(pins: PinInputs, powered: boolean): ModelResult {
  if (!powered) return unpower();
  const warnings: string[] = [];
  const a1 = resolve(get(pins, 12), '12', warnings);
  const a2 = resolve(get(pins, 8),  '8',  warnings);
  const a3 = resolve(get(pins, 4),  '4',  warnings);
  const a4 = resolve(get(pins, 2),  '2',  warnings);
  const b1 = resolve(get(pins, 11), '11', warnings);
  const b2 = resolve(get(pins, 7),  '7',  warnings);
  const b3 = resolve(get(pins, 5),  '5',  warnings);
  const b4 = resolve(get(pins, 1),  '1',  warnings);
  const c0 = resolve(get(pins, 14), '14', warnings);

  const a = a1 | (a2 << 1) | (a3 << 2) | (a4 << 3);
  const b = b1 | (b2 << 1) | (b3 << 2) | (b4 << 3);
  const total = a + b + c0;
  const s = total & 0xF;
  const c4 = (total >> 4) & 1;

  const outputs: Record<string, 0 | 1> = {
    '13': ((s >> 0) & 1) as 0 | 1,
    '10': ((s >> 1) & 1) as 0 | 1,
    '3':  ((s >> 2) & 1) as 0 | 1,
    '16': ((s >> 3) & 1) as 0 | 1,
    '15': c4 as 0 | 1,
  };
  return { outputs, warnings };
}

// ---------------------------------------------------------------------------
// 74153 Dual 4-to-1 mux
// ---------------------------------------------------------------------------
function model74153(pins: PinInputs, powered: boolean): ModelResult {
  if (!powered) return unpower();
  const warnings: string[] = [];
  const a   = resolve(get(pins, 14), '14', warnings);
  const b   = resolve(get(pins, 2),  '2',  warnings);
  const sel = (b << 1) | a;

  const g1  = resolve(get(pins, 1),  '1',  warnings);
  const c10 = resolve(get(pins, 6),  '6',  warnings);
  const c11 = resolve(get(pins, 5),  '5',  warnings);
  const c12 = resolve(get(pins, 4),  '4',  warnings);
  const c13 = resolve(get(pins, 3),  '3',  warnings);
  const c1  = [c10, c11, c12, c13] as (0 | 1)[];
  const y1: 0 | 1 = g1 ? 0 : c1[sel];

  const g2  = resolve(get(pins, 15), '15', warnings);
  const c20 = resolve(get(pins, 10), '10', warnings);
  const c21 = resolve(get(pins, 11), '11', warnings);
  const c22 = resolve(get(pins, 12), '12', warnings);
  const c23 = resolve(get(pins, 13), '13', warnings);
  const c2  = [c20, c21, c22, c23] as (0 | 1)[];
  const y2: 0 | 1 = g2 ? 0 : c2[sel];

  return { outputs: { '7': y1, '9': y2 }, warnings };
}

// ---------------------------------------------------------------------------
// 74139 Dual 2-to-4 decoder
// ---------------------------------------------------------------------------
function model74139(pins: PinInputs, powered: boolean): ModelResult {
  if (!powered) return unpower();
  const warnings: string[] = [];

  function decode(gPin: number, aPin: number, bPin: number, yPins: number[]): Record<string, 0 | 1> {
    const g   = resolve(get(pins, gPin), String(gPin), warnings);
    const a   = resolve(get(pins, aPin), String(aPin), warnings);
    const bv  = resolve(get(pins, bPin), String(bPin), warnings);
    const sel = (bv << 1) | a;
    const out: Record<string, 0 | 1> = {};
    for (let i = 0; i < yPins.length; i++) {
      out[String(yPins[i])] = (g === 1 ? 1 : i === sel ? 0 : 1) as 0 | 1;
    }
    return out;
  }

  const outputs = {
    ...decode(1,  2,  3,  [4,  5,  6,  7]),
    ...decode(15, 14, 13, [12, 11, 10, 9]),
  };
  return { outputs, warnings };
}

// ---------------------------------------------------------------------------
// 7447 BCD-to-7-segment decoder
// ---------------------------------------------------------------------------
const SEG7447: [0 | 1, 0 | 1, 0 | 1, 0 | 1, 0 | 1, 0 | 1, 0 | 1][] = [
  [1, 1, 1, 1, 1, 1, 0],  // 0
  [0, 1, 1, 0, 0, 0, 0],  // 1
  [1, 1, 0, 1, 1, 0, 1],  // 2
  [1, 1, 1, 1, 0, 0, 1],  // 3
  [0, 1, 1, 0, 0, 1, 1],  // 4
  [1, 0, 1, 1, 0, 1, 1],  // 5
  [0, 0, 1, 1, 1, 1, 1],  // 6
  [1, 1, 1, 0, 0, 0, 0],  // 7
  [1, 1, 1, 1, 1, 1, 1],  // 8
  [1, 1, 1, 0, 0, 1, 1],  // 9
  [0, 0, 0, 1, 1, 0, 1],  // 10
  [0, 0, 1, 1, 0, 0, 1],  // 11
  [0, 1, 0, 0, 0, 1, 1],  // 12
  [1, 0, 0, 1, 0, 1, 1],  // 13
  [0, 0, 0, 1, 1, 1, 1],  // 14
  [0, 0, 0, 0, 0, 0, 0],  // 15
];
const SEG_PINS = [9, 10, 11, 12, 13, 14, 15];

function model7447(pins: PinInputs, powered: boolean): ModelResult {
  if (!powered) return unpower();
  const warnings: string[] = [];

  const a   = resolve(get(pins, 7), '7', warnings);
  const b   = resolve(get(pins, 1), '1', warnings);
  const c   = resolve(get(pins, 2), '2', warnings);
  const d   = resolve(get(pins, 6), '6', warnings);
  const lt  = resolve(get(pins, 3), '3', warnings);
  const bi  = resolve(get(pins, 4), '4', warnings);

  if (bi === 0) {
    const outputs: Record<string, 0 | 1> = {};
    for (const p of SEG_PINS) outputs[String(p)] = 1;
    return { outputs, warnings };
  }
  if (lt === 0) {
    const outputs: Record<string, 0 | 1> = {};
    for (const p of SEG_PINS) outputs[String(p)] = 0;
    return { outputs, warnings };
  }

  const bcd = a | (b << 1) | (c << 2) | (d << 3);
  const segs = SEG7447[bcd];
  const outputs: Record<string, 0 | 1> = {};
  for (let i = 0; i < SEG_PINS.length; i++) {
    outputs[String(SEG_PINS[i])] = segs[i] ? 0 : 1;
  }
  return { outputs, warnings };
}

// ---------------------------------------------------------------------------
// 74147 10-to-4 priority encoder
// ---------------------------------------------------------------------------
function model74147(pins: PinInputs, powered: boolean): ModelResult {
  if (!powered) return unpower();
  const warnings: string[] = [];

  const pinMap: [number, number][] = [[1, 4], [2, 5], [3, 6], [4, 7], [5, 8], [6, 9], [12, 1], [13, 2], [14, 3]];
  const active: number[] = [];
  for (const [pin, digit] of pinMap) {
    const val = resolve(get(pins, pin), String(pin), warnings);
    if (val === 0) active.push(digit);
  }
  const code = active.length > 0 ? Math.max(...active) : 0;

  const a = (code >> 0) & 1;
  const bv = (code >> 1) & 1;
  const cv = (code >> 2) & 1;
  const dv = (code >> 3) & 1;
  const outputs: Record<string, 0 | 1> = {
    '11': (1 - a) as 0 | 1,
    '10': (1 - bv) as 0 | 1,
    '8':  (1 - cv) as 0 | 1,
    '7':  (1 - dv) as 0 | 1,
  };
  return { outputs, warnings };
}

// ---------------------------------------------------------------------------
// 74192 BCD up/down counter
// ---------------------------------------------------------------------------
function model74192(pins: PinInputs, powered: boolean): ModelResult {
  if (!powered) return unpower();
  const warnings: string[] = [];

  const qa = resolve(get(pins, 15), '15', warnings);
  const qb = resolve(get(pins, 1),  '1',  warnings);
  const qc = resolve(get(pins, 10), '10', warnings);
  const qd = resolve(get(pins, 9),  '9',  warnings);
  let qIn  = (qd << 3) | (qc << 2) | (qb << 1) | qa;
  if (qIn > 9) qIn = qIn % 10;

  const clr  = resolve(get(pins, 14), '14', warnings);
  const load = resolve(get(pins, 11), '11', warnings);
  const cu   = resolve(get(pins, 5),  '5',  warnings);
  const cd   = resolve(get(pins, 4),  '4',  warnings);

  let q: number;
  if (clr) {
    q = 0;
  } else if (load === 0) {
    q = qIn;
  } else {
    if (cu === 0 && cd === 1) q = (qIn + 1) % 10;
    else if (cu === 1 && cd === 0) q = (qIn - 1 + 10) % 10;
    else q = qIn;
  }

  const carry  = (cu === 0 && cd === 1 && q === 0 && qIn === 9) ? 1 : 0;
  const borrow = (cu === 1 && cd === 0 && q === 9 && qIn === 0) ? 1 : 0;

  const outputs: Record<string, 0 | 1> = {
    '3':  ((q >> 0) & 1) as 0 | 1,
    '2':  ((q >> 1) & 1) as 0 | 1,
    '7':  ((q >> 2) & 1) as 0 | 1,
    '6':  ((q >> 3) & 1) as 0 | 1,
    '13': (carry  ? 0 : 1) as 0 | 1,
    '12': (borrow ? 0 : 1) as 0 | 1,
  };
  return { outputs, warnings };
}

// ---------------------------------------------------------------------------
// Dispatch
// ---------------------------------------------------------------------------
const MODELS: Record<string, (pins: PinInputs, powered: boolean) => ModelResult> = {
  '7400': model7400, '7402': model7402, '7404': model7404, '7408': model7408,
  '7410': model7410, '7411': model7411, '7420': model7420, '7421': model7421,
  '7432': model7432, '7486': model7486, '7476': model7476, '7483': model7483,
  '74153': model74153, '74139': model74139, '7447': model7447, '74147': model74147,
  '74192': model74192,
};

// ---------------------------------------------------------------------------
// Public functions
// ---------------------------------------------------------------------------
export function icsTrace(chipId: string, pinInputs: PinInputs, powered = true): StepTrace {
  if (!CHIP_IDS.includes(chipId as ChipId)) throw new Error(`Unknown chip id ${chipId}`);
  if (typeof pinInputs !== 'object' || Array.isArray(pinInputs) || pinInputs === null) {
    throw new Error('pinInputs must be an object');
  }

  const model = MODELS[chipId];
  const result = model(pinInputs, powered);
  const warnings = result.warnings;
  const outputs = result.outputs;

  const normalizedInputs: Record<string, string> = {};
  for (const [k, v] of Object.entries(pinInputs)) {
    normalizedInputs[String(k)] = v === null ? 'float' : String(v);
  }
  const normalizedOutputs: Record<string, string> = {};
  for (const [k, v] of Object.entries(outputs)) {
    normalizedOutputs[k] = v === null ? '?' : String(v);
  }

  const state = {
    chip: chipId,
    powered,
    inputs: normalizedInputs,
    outputs: normalizedOutputs,
    warnings,
  };

  const key0 = !powered ? 'ics.unpowered' : 'ics.output';
  const key1 = !powered ? 'ics.unpowered' : warnings.length > 0 ? 'ics.floating_input' : 'ics.output';

  return {
    version: 1,
    domain: 'ics',
    steps: [
      { index: 0, label: `${chipId}: inputs loaded`,   state: { ...state }, changed: [],       explanation_key: key0 },
      { index: 1, label: `${chipId}: outputs computed`, state: { ...state }, changed: ['outputs'], explanation_key: key1 },
    ],
  };
}

export function checkIcs(spec: Record<string, unknown>, answer: unknown): Verdict {
  if (typeof answer !== 'object' || Array.isArray(answer) || answer === null) {
    return verdict(false, 0, null, 'invalid_format');
  }
  const ans = answer as Record<string, unknown>;

  let chipId: string;
  let pinInputs: PinInputs;
  let powered: boolean;
  try {
    chipId = String(spec['chip_id']);
    const rawPins = spec['pin_inputs'] as Record<string, unknown>;
    pinInputs = {};
    for (const [k, v] of Object.entries(rawPins)) {
      pinInputs[Number(k)] = v as 0 | 1 | null;
    }
    powered = spec['powered'] !== false;
  } catch {
    return verdict(false, 0, null, 'invalid_format');
  }

  let trace: StepTrace;
  try {
    trace = icsTrace(chipId, pinInputs, powered);
  } catch {
    return verdict(false, 0, null, 'invalid_format');
  }

  const expectedOutputs = trace.steps[1].state['outputs'] as Record<string, string>;
  const entries = Object.entries(ans).sort(([a], [b]) => a.localeCompare(b));
  for (let i = 0; i < entries.length; i++) {
    const [pinStr, givenVal] = entries[i];
    if (!(pinStr in expectedOutputs)) return verdict(false, 0, null, 'wrong_pin');
    if (String(givenVal) !== '0' && String(givenVal) !== '1') return verdict(false, 0, null, 'invalid_format');
    if (String(givenVal) !== expectedOutputs[pinStr]) return verdict(false, 0, i, 'wrong_output');
  }
  return verdict(true, 1.0, null, null);
}
