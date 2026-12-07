/**
 * Domain: combinational, the browser twin of packages/engines-py/combinational.py.
 * Comparator (1/2/4-bit), decoder (2:4, 3:8), priority encoder (4:2, 8:3),
 * and multiplexer as function generator. Not trusted for grading.
 */
import type { StepTrace, TraceStep, Verdict } from './trace';

export type CombinationalCircuit =
  | 'comparator_1' | 'comparator_2' | 'comparator_4'
  | 'decoder_2_4' | 'decoder_3_8'
  | 'encoder_4_2' | 'encoder_8_3'
  | 'mux_function';

const CIRCUITS: CombinationalCircuit[] = [
  'comparator_1', 'comparator_2', 'comparator_4',
  'decoder_2_4', 'decoder_3_8',
  'encoder_4_2', 'encoder_8_3',
  'mux_function',
];

export type ComparatorInputs = { A: string; B: string };
export type DecoderInputs = { address: string };
export type EncoderInputs = { inputs: string };
export type MuxInputs = { minterms: number[]; variables: 4 };
export type CombinationalInputs = ComparatorInputs | DecoderInputs | EncoderInputs | MuxInputs;

function verdictResult(correct: boolean, partial: number, first: number | null, category: string | null): Verdict {
  return { correct, partial_credit: partial, first_wrong_position: first, error_category: correct ? null : category };
}

function isBinary(s: unknown, len: number): s is string {
  return typeof s === 'string' && s.length === len && /^[01]+$/.test(s);
}

function validateInputs(circuit: CombinationalCircuit, inputs: unknown): void {
  if (typeof inputs !== 'object' || inputs === null || Array.isArray(inputs)) {
    throw new Error('inputs must be an object');
  }
  const inp = inputs as Record<string, unknown>;
  if (circuit === 'comparator_1') {
    if (!isBinary(inp.A, 1) || !isBinary(inp.B, 1)) throw new Error('A and B must be binary strings of length 1');
  } else if (circuit === 'comparator_2') {
    if (!isBinary(inp.A, 2) || !isBinary(inp.B, 2)) throw new Error('A and B must be binary strings of length 2');
  } else if (circuit === 'comparator_4') {
    if (!isBinary(inp.A, 4) || !isBinary(inp.B, 4)) throw new Error('A and B must be binary strings of length 4');
  } else if (circuit === 'decoder_2_4') {
    if (!isBinary(inp.address, 2)) throw new Error('address must be a binary string of length 2');
  } else if (circuit === 'decoder_3_8') {
    if (!isBinary(inp.address, 3)) throw new Error('address must be a binary string of length 3');
  } else if (circuit === 'encoder_4_2') {
    if (!isBinary(inp.inputs, 4)) throw new Error('inputs must be a binary string of length 4');
  } else if (circuit === 'encoder_8_3') {
    if (!isBinary(inp.inputs, 8)) throw new Error('inputs must be a binary string of length 8');
  } else if (circuit === 'mux_function') {
    if (inp.variables !== 4) throw new Error('mux_function only supports variables=4');
    if (!Array.isArray(inp.minterms) || inp.minterms.some((m) => typeof m !== 'number' || m < 0 || m > 15)) {
      throw new Error('minterms must be a list of integers from 0 to 15');
    }
  }
}

// ---------------------------------------------------------------------------
// Step recorder
// ---------------------------------------------------------------------------

class Recorder {
  state: Record<string, unknown>;
  steps: TraceStep[] = [];
  constructor(state: Record<string, unknown>) {
    this.state = state;
  }
  add(label: string, key: string, changed: string[], note?: string): void {
    const step: TraceStep = {
      index: this.steps.length,
      label,
      state: { ...this.state },
      changed: [...changed],
      explanation_key: key,
    };
    if (note) step.note = note;
    this.steps.push(step);
  }
}

// ---------------------------------------------------------------------------
// Comparator
// ---------------------------------------------------------------------------

function buildComparator(aBits: string, bBits: string): TraceStep[] {
  const n = aBits.length;
  const s = new Recorder({ A: aBits, B: bBits, bits: n, EQ: null, GT: null, LT: null });
  s.add(`Load A = ${aBits}, B = ${bBits}; compare bit by bit from MSB`, 'combinational.comparator.setup', []);

  let running = 'EQ';
  for (let i = 0; i < n; i += 1) {
    const bitPos = n - 1 - i;
    const aBit = aBits[i];
    const bBit = bBits[i];
    const result = aBit === bBit ? 'EQ' : aBit === '1' ? 'GT' : 'LT';
    if (running === 'EQ' && result !== 'EQ') running = result;
    s.state.bit = bitPos;
    s.state.A_bit = aBit;
    s.state.B_bit = bBit;
    s.state.result = result;
    s.add(`Bit ${bitPos}: A=${aBit}, B=${bBit} → ${result}`, 'combinational.comparator.bit', ['bit', 'A_bit', 'B_bit', 'result']);
  }

  s.state.A = aBits;
  s.state.B = bBits;
  s.state.bits = n;
  s.state.EQ = running === 'EQ' ? '1' : '0';
  s.state.GT = running === 'GT' ? '1' : '0';
  s.state.LT = running === 'LT' ? '1' : '0';
  s.add(`Result: EQ=${s.state.EQ}, GT=${s.state.GT}, LT=${s.state.LT}`, 'combinational.comparator.result', ['EQ', 'GT', 'LT']);
  return s.steps;
}

// ---------------------------------------------------------------------------
// Decoder
// ---------------------------------------------------------------------------

function buildDecoder(address: string): TraceStep[] {
  const m = address.length;
  const nOutputs = 1 << m;
  const outputsInit = '0'.repeat(nOutputs);
  const s = new Recorder({ address, outputs: outputsInit });
  s.add(`Load address = ${address}; all outputs low`, 'combinational.decoder.setup', []);

  const active = parseInt(address, 2);
  const outputs = Array(nOutputs).fill('0');
  outputs[nOutputs - 1 - active] = '1';
  const outputStr = outputs.join('');
  s.state.active_line = active;
  s.state.outputs = outputStr;
  s.add(`Address ${address} = ${active}: output line ${active} goes high`, 'combinational.decoder.output', ['active_line', 'outputs']);
  return s.steps;
}

// ---------------------------------------------------------------------------
// Priority encoder
// ---------------------------------------------------------------------------

function buildEncoder(inputBits: string): TraceStep[] {
  const n = inputBits.length;
  const outBits = Math.round(Math.log2(n)); // 2 for n=4, 3 for n=8
  const s = new Recorder({ inputs: inputBits, encoded: null, valid: null });
  s.add(`Load inputs = ${inputBits}; check from highest priority (MSB) downward`, 'combinational.encoder.setup', []);

  let highest = -1;
  for (let i = 0; i < n; i += 1) {
    const lineIndex = n - 1 - i;
    const active = inputBits[i] === '1';
    s.state.checking = lineIndex;
    s.state.active = active;
    s.add(`Check line ${lineIndex}: ${active ? 'active' : 'inactive'}`, 'combinational.encoder.priority', ['checking', 'active']);
    if (active && highest === -1) highest = lineIndex;
  }

  const encoded = highest >= 0 ? highest.toString(2).padStart(outBits, '0') : '0'.repeat(outBits);
  const valid = highest >= 0 ? '1' : '0';
  s.state.inputs = inputBits;
  s.state.encoded = encoded;
  s.state.valid = valid;
  const suffix = highest >= 0 ? ` (line ${highest})` : ' (no active input)';
  s.add(`Encoded output = ${encoded}, valid = ${valid}${suffix}`, 'combinational.encoder.output', ['encoded', 'valid']);
  return s.steps;
}

// ---------------------------------------------------------------------------
// MUX as function generator
// ---------------------------------------------------------------------------

function buildMuxFunction(minterms: number[]): TraceStep[] {
  const mintermsSet = new Set(minterms);
  const s = new Recorder({
    minterms: [...minterms],
    variables: 4,
    select_vars: ['A', 'B', 'C'],
    data_var: 'D',
    table: null,
  });
  s.add('Load minterms; identify select lines A,B,C and data variable D', 'combinational.mux.setup', []);

  const dataInputs: string[] = [];
  for (let sel = 0; sel < 8; sel += 1) {
    const minterm_d0 = sel * 2;
    const minterm_d1 = sel * 2 + 1;
    const f_d0 = mintermsSet.has(minterm_d0) ? 1 : 0;
    const f_d1 = mintermsSet.has(minterm_d1) ? 1 : 0;
    let di: string;
    if (f_d0 === 0 && f_d1 === 0) di = '0';
    else if (f_d0 === 1 && f_d1 === 1) di = '1';
    else if (f_d0 === 1 && f_d1 === 0) di = "D'";
    else di = 'D';
    dataInputs.push(di);
    const selBits = sel.toString(2).padStart(3, '0');
    s.state.select = selBits;
    s.state.minterm_d0 = minterm_d0;
    s.state.minterm_d1 = minterm_d1;
    s.state.f_d0 = f_d0;
    s.state.f_d1 = f_d1;
    s.state.data_input = di;
    s.add(
      `Select ${selBits}: minterms ${minterm_d0}(D=0)=${f_d0}, ${minterm_d1}(D=1)=${f_d1} → I${sel}=${di}`,
      'combinational.mux.select',
      ['select', 'minterm_d0', 'minterm_d1', 'f_d0', 'f_d1', 'data_input'],
    );
  }

  s.state.minterms = [...minterms];
  s.state.data_inputs = dataInputs;
  s.add(`Data inputs I0–I7: ${dataInputs.join(', ')}`, 'combinational.mux.result', ['data_inputs']);
  return s.steps;
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

export function combinationalTrace(circuit: CombinationalCircuit, inputs: CombinationalInputs): StepTrace {
  if (!CIRCUITS.includes(circuit)) throw new Error(`circuit must be one of ${CIRCUITS.join(', ')}`);
  validateInputs(circuit, inputs);

  let steps: TraceStep[];
  if (circuit.startsWith('comparator_')) {
    const { A, B } = inputs as ComparatorInputs;
    steps = buildComparator(A, B);
  } else if (circuit.startsWith('decoder_')) {
    const { address } = inputs as DecoderInputs;
    steps = buildDecoder(address);
  } else if (circuit.startsWith('encoder_')) {
    const { inputs: inputBits } = inputs as EncoderInputs;
    steps = buildEncoder(inputBits);
  } else {
    const { minterms } = inputs as MuxInputs;
    steps = buildMuxFunction(minterms);
  }
  return { version: 1, domain: 'combinational', steps };
}

// ---------------------------------------------------------------------------
// Checker
// ---------------------------------------------------------------------------

export interface ComparatorSpec { circuit: CombinationalCircuit; inputs: ComparatorInputs }
export interface DecoderSpec { circuit: CombinationalCircuit; inputs: DecoderInputs }
export interface EncoderSpec { circuit: CombinationalCircuit; inputs: EncoderInputs }
export interface MuxSpec { circuit: 'mux_function'; inputs: MuxInputs }
export type CombinationalSpec = { circuit: CombinationalCircuit; inputs: CombinationalInputs };

export function checkCombinational(spec: CombinationalSpec, answer: unknown): Verdict {
  if (typeof spec !== 'object' || spec === null || !('circuit' in spec) || !('inputs' in spec)) {
    return verdictResult(false, 0, null, 'invalid_format');
  }
  let trace: StepTrace;
  try {
    trace = combinationalTrace(spec.circuit, spec.inputs);
  } catch {
    return verdictResult(false, 0, null, 'invalid_format');
  }
  if (typeof answer !== 'object' || answer === null || Array.isArray(answer)) {
    return verdictResult(false, 0, null, 'invalid_format');
  }
  const ans = answer as Record<string, unknown>;
  const final = trace.steps.at(-1)!.state;

  if (spec.circuit.startsWith('comparator_')) {
    for (const key of ['EQ', 'GT', 'LT'] as const) {
      if (ans[key] === undefined) return verdictResult(false, 0, null, 'invalid_format');
      if (String(ans[key]).trim() !== final[key]) return verdictResult(false, 0, null, 'wrong_output');
    }
    return verdictResult(true, 1.0, null, null);
  }

  if (spec.circuit.startsWith('decoder_')) {
    if (ans.outputs === undefined) return verdictResult(false, 0, null, 'invalid_format');
    if (String(ans.outputs).trim() !== final.outputs) return verdictResult(false, 0, null, 'wrong_output');
    return verdictResult(true, 1.0, null, null);
  }

  if (spec.circuit.startsWith('encoder_')) {
    if (ans.encoded === undefined || ans.valid === undefined) return verdictResult(false, 0, null, 'invalid_format');
    if (String(ans.encoded).trim() !== final.encoded) return verdictResult(false, 0, null, 'wrong_priority');
    if (String(ans.valid).trim() !== final.valid) return verdictResult(false, 0, null, 'wrong_output');
    return verdictResult(true, 1.0, null, null);
  }

  // mux_function
  const expected = final.data_inputs as string[];
  if (!Array.isArray(ans.data_inputs) || ans.data_inputs.length !== expected.length) {
    return verdictResult(false, 0, null, 'invalid_format');
  }
  const given = (ans.data_inputs as unknown[]).map((x) => String(x).trim());
  if (JSON.stringify(given) !== JSON.stringify(expected)) return verdictResult(false, 0, null, 'wrong_mux_inputs');
  return verdictResult(true, 1.0, null, null);
}
