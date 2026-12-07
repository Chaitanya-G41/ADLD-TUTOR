/**
 * Domain: adders, the browser twin of packages/engines-py/adders.py.
 * 4-bit ripple-carry adder (RCA) vs carry-lookahead adder (CLA), plus comparison mode.
 * Not trusted for grading.
 */
import type { StepTrace, TraceStep, Verdict } from './trace';

export type AdderType = 'rca' | 'cla' | 'compare';
const ADDERS: AdderType[] = ['rca', 'cla', 'compare'];
const BITS = 4;
const RCA_DELAY = 2 * BITS + 1; // 9
const CLA_DELAY = 4;             // 1 (GP) + 2 (carry) + 1 (sum)

function verdictResult(
  correct: boolean,
  partial: number,
  first: number | null,
  category: string | null,
): Verdict {
  return { correct, partial_credit: partial, first_wrong_position: first, error_category: correct ? null : category };
}

function bits4(value: number): string {
  return ((value & 0xf) >>> 0).toString(2).padStart(BITS, '0');
}

function bitAt(bitsStr: string, position: number): number {
  // bitsStr is MSB-first; bit 0 (LSB) is at index BITS-1
  return parseInt(bitsStr[BITS - 1 - position], 10);
}

function validate(A: unknown, B: unknown, cin: unknown, adder: string): void {
  if (!ADDERS.includes(adder as AdderType)) throw new Error(`adder must be one of ${ADDERS.join(', ')}`);
  if (typeof cin !== 'number' || !Number.isInteger(cin) || cin < 0 || cin > 1) throw new Error('cin must be 0 or 1');
  for (const [name, value] of [['A', A], ['B', B]] as const) {
    if (typeof value !== 'number' || !Number.isInteger(value) || value < 0 || value > 15) {
      throw new Error(`${name} must be an integer from 0 to 15`);
    }
  }
}

class Recorder {
  state: Record<string, unknown>;
  steps: TraceStep[] = [];
  constructor(state: Record<string, unknown>) {
    this.state = { ...state };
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

export function addersTrace(A: number, B: number, cin = 0, adder: AdderType = 'rca'): StepTrace {
  validate(A, B, cin, adder);
  const steps = adder === 'rca' ? rca(A, B, cin) : adder === 'cla' ? cla(A, B, cin) : compare(A, B, cin);
  return { version: 1, domain: 'adders', steps };
}

// ---------------------------------------------------------------------------
// Ripple-carry adder
// ---------------------------------------------------------------------------

function rca(A: number, B: number, cin: number): TraceStep[] {
  const aStr = bits4(A);
  const bStr = bits4(B);
  const cinStr = String(cin);

  const carryChain: string[] = [cinStr, '?', '?', '?'];
  const sumBits: string[] = ['?', '?', '?', '?']; // index = bit position (0 = LSB)

  const s = new Recorder({ A: aStr, B: bStr, cin: cinStr, adder: 'rca', sum: null, cout: null });
  s.add(`Load A = ${A} (${aStr}) and B = ${B} (${bStr}), carry-in = ${cin}`, 'adders.setup', []);

  let carry = cin;
  for (let bit = 0; bit < BITS; bit += 1) {
    const a_i = bitAt(aStr, bit);
    const b_i = bitAt(bStr, bit);
    const sum_i = a_i ^ b_i ^ carry;
    const cout_i = (a_i & b_i) | (a_i & carry) | (b_i & carry);

    sumBits[bit] = String(sum_i);
    // confirm carry into this bit (carry_chain[bit] is already set by previous iteration or init)
    carryChain[bit] = String(carry);

    // Snapshot carry_chain before revealing the next carry
    const chainSnapshot = [...carryChain];

    // Now reveal carry into next bit so subsequent steps can read it
    if (bit + 1 < BITS) carryChain[bit + 1] = String(cout_i);

    // Build MSB-first partial sum
    const partial = Array.from({ length: BITS }, (_, k) => sumBits[BITS - 1 - k]).join('');

    s.state.bit = bit;
    s.state.a_i = String(a_i);
    s.state.b_i = String(b_i);
    s.state.cin_i = String(carry);
    s.state.sum_i = String(sum_i);
    s.state.cout_i = String(cout_i);
    s.state.carry_chain = chainSnapshot;
    s.state.partial_sum = partial;

    s.add(
      `Bit ${bit}: ${a_i} + ${b_i} + carry ${carry} = sum ${sum_i}, carry-out ${cout_i}`,
      'adders.rca.bit',
      ['bit', 'a_i', 'b_i', 'cin_i', 'sum_i', 'cout_i', 'carry_chain', 'partial_sum'],
    );
    carry = cout_i;
  }

  const sumStr = Array.from({ length: BITS }, (_, k) => sumBits[BITS - 1 - k]).join('');
  const coutStr = String(carry);

  // Remove per-bit state keys
  for (const key of ['bit', 'a_i', 'b_i', 'cin_i', 'sum_i', 'cout_i', 'carry_chain', 'partial_sum']) {
    delete s.state[key];
  }
  s.state.sum = sumStr;
  s.state.cout = coutStr;
  s.state.gate_delay = RCA_DELAY;
  s.add(
    `RCA result: ${A} + ${B} + cin ${cin} = ${parseInt(sumStr, 2)} (sum=${sumStr}, cout=${coutStr}), gate delay = ${RCA_DELAY}`,
    'adders.rca.result',
    ['sum', 'cout', 'gate_delay'],
  );
  return s.steps;
}

// ---------------------------------------------------------------------------
// Carry-lookahead adder
// ---------------------------------------------------------------------------

function cla(A: number, B: number, cin: number): TraceStep[] {
  const aStr = bits4(A);
  const bStr = bits4(B);
  const cinStr = String(cin);

  const s = new Recorder({ A: aStr, B: bStr, cin: cinStr, adder: 'cla', G: null, P: null, carries: null, sum: null, cout: null });
  s.add(`Load A = ${A} (${aStr}) and B = ${B} (${bStr}), carry-in = ${cin}`, 'adders.setup', []);

  const G: number[] = [];
  const P: number[] = [];
  for (let i = 0; i < BITS; i += 1) {
    const a_i = bitAt(aStr, i);
    const b_i = bitAt(bStr, i);
    G.push(a_i & b_i);
    P.push(a_i ^ b_i);
  }
  const GStr = G.map(String);
  const PStr = P.map(String);

  s.state.G = GStr;
  s.state.P = PStr;
  s.add(
    'Compute generate G_i = A_i AND B_i and propagate P_i = A_i XOR B_i for all 4 bits in parallel',
    'adders.cla.gp',
    ['G', 'P'],
  );

  // CLA carry equations
  const c0 = cin;
  const c1 = G[0] | (P[0] & c0);
  const c2 = G[1] | (P[1] & G[0]) | (P[1] & P[0] & c0);
  const c3 = G[2] | (P[2] & G[1]) | (P[2] & P[1] & G[0]) | (P[2] & P[1] & P[0] & c0);
  const c4 = G[3] | (P[3] & G[2]) | (P[3] & P[2] & G[1]) |
             (P[3] & P[2] & P[1] & G[0]) | (P[3] & P[2] & P[1] & P[0] & c0);
  const carries = [c0, c1, c2, c3, c4];
  const carriesStr = carries.map(String);

  s.state.carries = carriesStr;
  s.add(
    'Compute all carry terms simultaneously using CLA equations: C1..C4 from G, P and C0',
    'adders.cla.carry',
    ['carries'],
  );

  const sumBits = P.map((p, i) => p ^ carries[i]);
  const sumStr = Array.from({ length: BITS }, (_, k) => String(sumBits[BITS - 1 - k])).join('');
  const coutStr = String(c4);

  s.state.sum = sumStr;
  s.state.cout = coutStr;
  s.add(
    `Compute sum bits S_i = P_i XOR C_i for all bits in parallel: sum = ${sumStr}`,
    'adders.cla.sum',
    ['sum', 'cout'],
  );

  s.state.gate_delay = CLA_DELAY;
  s.add(
    `CLA result: ${A} + ${B} + cin ${cin} = ${parseInt(sumStr, 2)} (sum=${sumStr}, cout=${coutStr}), gate delay = ${CLA_DELAY}`,
    'adders.cla.result',
    ['gate_delay'],
  );
  return s.steps;
}

// ---------------------------------------------------------------------------
// Compare: RCA steps then CLA steps then delay comparison
// ---------------------------------------------------------------------------

function compare(A: number, B: number, cin: number): TraceStep[] {
  const aStr = bits4(A);
  const bStr = bits4(B);
  const cinStr = String(cin);

  const s = new Recorder({
    A: aStr, B: bStr, cin: cinStr, adder: 'compare',
    sum: null, cout: null, rca_delay: null, cla_delay: null, speedup: null,
  });
  s.add(`Load A = ${A} (${aStr}) and B = ${B} (${bStr}), carry-in = ${cin}`, 'adders.setup', []);

  // --- RCA phase ---
  const carryChain: string[] = [cinStr, '?', '?', '?'];
  const sumBitsRca: string[] = ['?', '?', '?', '?'];
  let carry = cin;

  for (let bit = 0; bit < BITS; bit += 1) {
    const a_i = bitAt(aStr, bit);
    const b_i = bitAt(bStr, bit);
    const sum_i = a_i ^ b_i ^ carry;
    const cout_i = (a_i & b_i) | (a_i & carry) | (b_i & carry);

    sumBitsRca[bit] = String(sum_i);
    carryChain[bit] = String(carry);
    // Snapshot before revealing next carry
    const chainSnapshot = [...carryChain];
    if (bit + 1 < BITS) carryChain[bit + 1] = String(cout_i);

    const partial = Array.from({ length: BITS }, (_, k) => sumBitsRca[BITS - 1 - k]).join('');

    s.state.phase = 'rca';
    s.state.bit = bit;
    s.state.a_i = String(a_i);
    s.state.b_i = String(b_i);
    s.state.cin_i = String(carry);
    s.state.sum_i = String(sum_i);
    s.state.cout_i = String(cout_i);
    s.state.carry_chain = chainSnapshot;
    s.state.partial_sum = partial;

    s.add(
      `RCA bit ${bit}: ${a_i} + ${b_i} + carry ${carry} = sum ${sum_i}, carry-out ${cout_i}`,
      'adders.rca.bit',
      ['phase', 'bit', 'a_i', 'b_i', 'cin_i', 'sum_i', 'cout_i', 'carry_chain', 'partial_sum'],
    );
    carry = cout_i;
  }

  // --- CLA phase ---
  const G: number[] = [];
  const P: number[] = [];
  for (let i = 0; i < BITS; i += 1) {
    const a_i = bitAt(aStr, i);
    const b_i = bitAt(bStr, i);
    G.push(a_i & b_i);
    P.push(a_i ^ b_i);
  }

  for (const key of ['phase', 'bit', 'a_i', 'b_i', 'cin_i', 'sum_i', 'cout_i', 'carry_chain', 'partial_sum']) {
    delete s.state[key];
  }

  s.state.G = G.map(String);
  s.state.P = P.map(String);
  s.state.phase = 'cla';
  s.add(
    'CLA: compute generate G_i = A_i AND B_i and propagate P_i = A_i XOR B_i for all bits in parallel',
    'adders.cla.gp',
    ['G', 'P', 'phase'],
  );

  const c0 = cin;
  const c1 = G[0] | (P[0] & c0);
  const c2 = G[1] | (P[1] & G[0]) | (P[1] & P[0] & c0);
  const c3 = G[2] | (P[2] & G[1]) | (P[2] & P[1] & G[0]) | (P[2] & P[1] & P[0] & c0);
  const c4 = G[3] | (P[3] & G[2]) | (P[3] & P[2] & G[1]) |
             (P[3] & P[2] & P[1] & G[0]) | (P[3] & P[2] & P[1] & P[0] & c0);
  const carries = [c0, c1, c2, c3, c4];

  s.state.carries = carries.map(String);
  s.add(
    'CLA: compute all carry terms simultaneously using CLA equations',
    'adders.cla.carry',
    ['carries'],
  );

  const sumBitsCla = P.map((p, i) => p ^ carries[i]);
  const sumStr = Array.from({ length: BITS }, (_, k) => String(sumBitsCla[BITS - 1 - k])).join('');

  s.state.sum = sumStr;
  s.state.cout = String(c4);
  s.add(`CLA: compute sum bits S_i = P_i XOR C_i in parallel: sum = ${sumStr}`, 'adders.cla.sum', ['sum', 'cout']);

  for (const key of ['phase', 'G', 'P', 'carries']) delete s.state[key];

  const speedup = Math.round((RCA_DELAY / CLA_DELAY) * 100) / 100;
  s.state.rca_delay = RCA_DELAY;
  s.state.cla_delay = CLA_DELAY;
  s.state.speedup = `${speedup}x`;
  s.add(
    `Gate-delay comparison: RCA = ${RCA_DELAY} delays, CLA = ${CLA_DELAY} delays, speedup = ${speedup}x`,
    'adders.compare',
    ['rca_delay', 'cla_delay', 'speedup'],
  );
  return s.steps;
}

// ---------------------------------------------------------------------------
// Checker
// ---------------------------------------------------------------------------

export interface AddersSpec {
  A: number;
  B: number;
  cin: number;
  adder: AdderType;
}

export function checkAdders(spec: AddersSpec, answer: unknown): Verdict {
  let A: number, B: number, cin: number, adder: AdderType;
  try {
    A = Number(spec.A);
    B = Number(spec.B);
    cin = Number(spec.cin);
    adder = spec.adder as AdderType;
    validate(A, B, cin, adder);
  } catch {
    return verdictResult(false, 0, null, 'invalid_format');
  }

  if (typeof answer !== 'object' || answer === null || Array.isArray(answer)) {
    return verdictResult(false, 0, null, 'invalid_format');
  }
  const ans = answer as Record<string, unknown>;

  const trace = addersTrace(A, B, cin, adder);
  const last = trace.steps.at(-1)!.state as Record<string, unknown>;

  if ('sum' in ans) {
    const givenSum = String(ans.sum).trim();
    if (givenSum.length !== BITS || !/^[01]+$/.test(givenSum)) {
      return verdictResult(false, 0, null, 'invalid_format');
    }
    if (givenSum !== last.sum) return verdictResult(false, 0, null, 'wrong_sum');
  }

  if ('cout' in ans) {
    const givenCout = String(ans.cout).trim();
    if (givenCout !== '0' && givenCout !== '1') return verdictResult(false, 0, null, 'invalid_format');
    if (givenCout !== last.cout) return verdictResult(false, 0, null, 'wrong_carry');
  }

  if ('G' in ans || 'P' in ans) {
    const gpStep = trace.steps.find((s) => s.explanation_key === 'adders.cla.gp');
    if (!gpStep) return verdictResult(false, 0, null, 'invalid_format');
    if ('G' in ans) {
      const givenG = (ans.G as unknown[]).map(String);
      if (JSON.stringify(givenG) !== JSON.stringify(gpStep.state.G)) {
        return verdictResult(false, 0, null, 'wrong_generate');
      }
    }
    if ('P' in ans) {
      const givenP = (ans.P as unknown[]).map(String);
      if (JSON.stringify(givenP) !== JSON.stringify(gpStep.state.P)) {
        return verdictResult(false, 0, null, 'wrong_propagate');
      }
    }
  }

  if ('gate_delay' in ans) {
    const givenDelay = Number(ans.gate_delay);
    const expectedDelay = (last.gate_delay ?? last.rca_delay) as number;
    if (givenDelay !== expectedDelay) return verdictResult(false, 0, null, 'wrong_delay');
  }

  return verdictResult(true, 1.0, null, null);
}
