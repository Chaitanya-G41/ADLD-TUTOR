/**
 * Domain: cpu — browser twin of packages/engines-py/cpu.py.
 * 4-bit Harvard-architecture CPU stepper and assembler.
 * Not trusted for grading; the Python engine is authoritative.
 */
import type { StepTrace, TraceStep, Verdict } from './trace';

// ---------------------------------------------------------------------------
// ISA definition
// ---------------------------------------------------------------------------

const OPCODES: Record<string, number> = {
  MOV: 0b0000, ADD: 0b0001, SUB: 0b0010, AND: 0b0011,
  XOR: 0b0100, NOT: 0b0101, OR:  0b0110, MOVI: 0b0111,
  LOAD: 0b1000, STORE: 0b1001, BRANCH: 0b1010, BRANCHC: 0b1011,
  HALT: 0b1111,
};
const OPCODE_TO_NAME: Record<number, string> = {};
for (const [k, v] of Object.entries(OPCODES)) OPCODE_TO_NAME[v] = k;

const PROFILE_A = new Set(['MOV','ADD','SUB','AND','XOR','NOT','MOVI','HALT']);
const PROFILE_B_EXTRA = new Set(['LOAD','STORE','BRANCH','BRANCHC']);

const CONDITION_CODES: Record<string, number> = { ZERO: 0, NONZERO: 1, CARRY: 2 };
const CONDITION_NAMES: Record<number, string> = { 0: 'ZERO', 1: 'NONZERO', 2: 'CARRY' };

const DATA_MASK  = 0xF;
const ADDR_MASK  = 0xFF;
const PC_MASK    = 0xFF;
const INSTR_MASK = 0xFFFF;

// ---------------------------------------------------------------------------
// Assembler error
// ---------------------------------------------------------------------------

class AssemblerError extends Error {
  constructor(msg: string) { super(msg); this.name = 'AssemblerError'; }
}

function parseReg(tok: string): number {
  const m = tok.trim().match(/^[Rr]([0-7])$/);
  if (!m) throw new AssemblerError(`Expected register R0–R7, got ${tok}`);
  return parseInt(m[1], 10);
}

function parseImm(tok: string, bits: number): number {
  tok = tok.trim();
  const v = tok.startsWith('0x') || tok.startsWith('0X')
    ? parseInt(tok, 16) : parseInt(tok, 10);
  if (isNaN(v)) throw new AssemblerError(`Expected integer literal, got ${tok}`);
  if (v < 0 || v >= (1 << bits)) throw new AssemblerError(`Immediate ${v} out of range for ${bits}-bit field`);
  return v;
}

function resolveLabel(tok: string, labels: Map<string, number>, lineno: number): number {
  tok = tok.trim();
  if (labels.has(tok)) return labels.get(tok)!;
  const v = tok.startsWith('0x') ? parseInt(tok, 16) : parseInt(tok, 10);
  if (isNaN(v)) throw new AssemblerError(`Line ${lineno}: undefined label ${tok}`);
  if (v < 0 || v > 255) throw new AssemblerError(`Line ${lineno}: address ${v} out of range 0–255`);
  return v;
}

export function assemble(source: string, profile = 'A', orEnabled = false): number[] {
  const allowed = new Set(PROFILE_A);
  if (profile === 'B') for (const x of PROFILE_B_EXTRA) allowed.add(x);
  if (orEnabled) allowed.add('OR');
  if (!['A','B','RVCE'].includes(profile)) throw new Error("profile must be A, B or RVCE");

  const lines: [number, number, string][] = [];
  const labels = new Map<string, number>();
  let addr = 0;

  const rawLines = source.split('\n');
  for (let lineno = 1; lineno <= rawLines.length; lineno++) {
    const raw = rawLines[lineno - 1];
    const line = profile === 'RVCE'
      ? raw.split(';')[0].trim().replace(/\bR\u00d8/gi, 'R0')
      : raw.split('#')[0].trim();
    if (!line) continue;
    if (line.endsWith(':')) {
      const label = line.slice(0, -1).trim();
      if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(label)) throw new AssemblerError(`Line ${lineno}: invalid label ${label}`);
      labels.set(label, addr);
      continue;
    }
    lines.push([lineno, addr, line]);
    addr++;
  }

  if (addr > 256) throw new AssemblerError(`Program has ${addr} instructions; maximum is 256`);

  const words: number[] = [];
  for (const [lineno, , line] of lines) {
    let parts = line.trim().split(/[,\s]+/).filter(Boolean);
    let mnemonic = parts[0].toUpperCase();
    if (profile === 'RVCE') {
      if (['ADD','SUB','AND','XOR','OR'].includes(mnemonic) && parts.length === 4) {
        parts = [mnemonic, parts[3], parts[1], parts[2]];
      } else if (['MOV','NOT'].includes(mnemonic) && parts.length === 3) {
        if (mnemonic === 'MOV' && /^#[0-9a-f]$/i.test(parts[1])) {
          mnemonic = 'MOVI';
          parts = [mnemonic, parts[2], String(parseInt(parts[1].slice(1), 16))];
        } else {
          parts = [mnemonic, parts[2], parts[1]];
        }
      } else if (mnemonic !== 'HALT' || parts.length !== 1) {
        throw new AssemblerError('Invalid manual instruction on line ' + lineno);
      }
    }

    if (!(mnemonic in OPCODES)) throw new AssemblerError(`Line ${lineno}: unknown mnemonic ${mnemonic}`);
    if (!allowed.has(mnemonic)) throw new AssemblerError(`Line ${lineno}: ${mnemonic} not in profile ${profile}`);

    const op = OPCODES[mnemonic];
    let word = op << 12;

    try {
      if (['ADD','SUB','AND','XOR','OR'].includes(mnemonic)) {
        word |= (parseReg(parts[1]) << 9) | (parseReg(parts[2]) << 6) | (parseReg(parts[3]) << 3);
      } else if (mnemonic === 'MOV' || mnemonic === 'NOT') {
        word |= (parseReg(parts[1]) << 9) | (parseReg(parts[2]) << 6);
      } else if (mnemonic === 'MOVI') {
        word |= (parseReg(parts[1]) << 9) | (parseImm(parts[2], 4) << 2);
      } else if (mnemonic === 'LOAD') {
        word |= (parseReg(parts[1]) << 9) | (resolveLabel(parts[2], labels, lineno) & ADDR_MASK);
      } else if (mnemonic === 'STORE') {
        word |= (parseReg(parts[1]) << 9) | (resolveLabel(parts[2], labels, lineno) & ADDR_MASK);
      } else if (mnemonic === 'BRANCH') {
        word |= resolveLabel(parts[1], labels, lineno) & ADDR_MASK;
      } else if (mnemonic === 'BRANCHC') {
        const condName = parts[1].toUpperCase();
        if (!(condName in CONDITION_CODES)) throw new AssemblerError(`Line ${lineno}: unknown condition ${condName}`);
        word |= (CONDITION_CODES[condName] << 9) | (resolveLabel(parts[2], labels, lineno) & ADDR_MASK);
      }
      // HALT: opcode only
    } catch (e) {
      if (e instanceof AssemblerError) throw e;
      throw new AssemblerError(`Line ${lineno}: ${(e as Error).message}`);
    }

    words.push(word & INSTR_MASK);
  }
  return words;
}

// ---------------------------------------------------------------------------
// CPU state
// ---------------------------------------------------------------------------

interface CpuState {
  regs:   number[];   // 8 × 4-bit
  ram:    number[];   // 256 × 4-bit
  pc:     number;
  zero:   boolean;
  carry:  boolean;
  halted: boolean;
}

function newState(): CpuState {
  return { regs: new Array(8).fill(0), ram: new Array(256).fill(0), pc: 0, zero: false, carry: false, halted: false };
}

function copyState(s: CpuState): CpuState {
  return { regs: [...s.regs], ram: [...s.ram], pc: s.pc, zero: s.zero, carry: s.carry, halted: s.halted };
}

function decodeInstr(instr: number) {
  const opcode = (instr >> 12) & 0xF;
  const rd     = (instr >> 9)  & 0x7;
  const rs1    = (instr >> 6)  & 0x7;
  const rs2    = (instr >> 3)  & 0x7;
  const imm4   = (instr >> 2)  & 0xF;
  const addr_v = instr & 0xFF;
  const cond   = (instr >> 9)  & 0x7;
  return {
    opcode: opcode.toString(2).padStart(4, '0'),
    name:   OPCODE_TO_NAME[opcode] ?? `UNDEF_${opcode.toString(2).padStart(4,'0')}`,
    rd, rs1, rs2, imm4, addr: addr_v,
    cond: CONDITION_NAMES[cond] ?? String(cond),
  };
}

type DecodeInfo = ReturnType<typeof decodeInstr>;

function instrText(d: DecodeInfo, profile: string): string {
  if (profile === 'RVCE') {
    if (d.name === 'MOVI') return 'MOV #' + d.imm4.toString(16).toUpperCase() + ', R' + d.rd;
    if (['MOV', 'NOT'].includes(d.name)) return d.name + ' R' + d.rs1 + ', R' + d.rd;
    if (['ADD','SUB','AND','XOR','OR'].includes(d.name))
      return d.name + ' R' + d.rs1 + ', R' + d.rs2 + ', R' + d.rd;
  }
  if (['ADD','SUB','AND','XOR','OR'].includes(d.name)) return `${d.name} R${d.rd}, R${d.rs1}, R${d.rs2}`;
  if (d.name === 'MOV' || d.name === 'NOT') return `${d.name} R${d.rd}, R${d.rs1}`;
  if (d.name === 'MOVI')    return `MOVI R${d.rd}, ${d.imm4}`;
  if (d.name === 'LOAD')    return `LOAD R${d.rd}, ${d.addr}`;
  if (d.name === 'STORE')   return `STORE R${d.rs1}, ${d.addr}`;
  if (d.name === 'BRANCH')  return `BRANCH ${d.addr}`;
  if (d.name === 'BRANCHC') return `BRANCHC ${d.cond}, ${d.addr}`;
  return d.name;
}

function stateDict(s: CpuState, instr?: number, decode?: DecodeInfo,
                   busA?: number | null, busB?: number | null, busC?: number | null): Record<string, unknown> {
  const d: Record<string, unknown> = {
    pc:    s.pc,
    regs:  s.regs.map(r => r.toString(16).toUpperCase()),
    ram:   s.ram.map(v => v.toString(16).toUpperCase()),
    zero:  s.zero,
    carry: s.carry,
    halt:  s.halted,
    display: (s.regs[0] & 0xF).toString(16).toUpperCase(),
  };
  if (instr !== undefined) {
    d['instr']     = instr.toString(2).padStart(16, '0');
    d['instr_hex'] = instr.toString(16).toUpperCase().padStart(4, '0');
  }
  if (decode) d['decode'] = { ...decode };
  if (busA !== null && busA !== undefined) d['bus_a'] = busA.toString(16).toUpperCase();
  if (busB !== null && busB !== undefined) d['bus_b'] = busB.toString(16).toUpperCase();
  if (busC !== null && busC !== undefined) d['bus_c'] = busC.toString(16).toUpperCase();
  return d;
}

function makeStep(index: number, label: string, state: Record<string, unknown>,
                  changed: string[], key: string): TraceStep {
  return { index, label, state, changed, explanation_key: key };
}

// ---------------------------------------------------------------------------
// CPU trace
// ---------------------------------------------------------------------------

export function cpuTrace(
  source: string,
  profile = 'A',
  orEnabled = false,
  maxSteps = 128,
  initialRam: number[] | null = null,
): StepTrace {
  if (typeof source !== 'string') throw new Error('source must be a string');
  if (!['A','B','RVCE'].includes(profile)) throw new Error("profile must be A, B or RVCE");
  if (typeof orEnabled !== 'boolean') throw new Error('orEnabled must be a boolean');
  if (!Number.isInteger(maxSteps) || maxSteps < 1 || maxSteps > 512) throw new Error('maxSteps must be 1–512');

  let rom: number[];
  try {
    rom = assemble(source, profile, orEnabled);
  } catch (e) {
    throw new Error(`Assembly error: ${(e as Error).message}`);
  }

  const state = newState();
  if (initialRam) {
    for (let i = 0; i < Math.min(initialRam.length, 256); i++) {
      state.ram[i] = initialRam[i] & DATA_MASK;
    }
  }

  const steps: TraceStep[] = [];
  steps.push(makeStep(0, 'Initial state', stateDict(state), [], 'cpu.fetch'));

  let cycle = 0;
  while (!state.halted && cycle < maxSteps) {
    const pc = state.pc;
    if (pc >= rom.length) {
      state.halted = true;
      steps.push(makeStep(steps.length, `PC=${pc}: end of program`, stateDict(state), ['halt'], 'cpu.halt'));
      break;
    }

    const instr  = rom[pc];
    const decode = decodeInstr(instr);
    const name   = decode.name;

    const fetchState = copyState(state);
    const fetchChanged = cycle > 0 ? ['pc', 'instr', 'instr_hex', 'decode'] : ['instr', 'instr_hex', 'decode'];
    steps.push(makeStep(steps.length, `Cycle ${cycle + 1} Fetch: PC=${pc} -> ${name}`,
      stateDict(fetchState, instr, decode), fetchChanged, 'cpu.fetch'));

    const { rd, rs1, rs2 } = decode;
    const busA: number | null = !['BRANCH','BRANCHC','HALT','LOAD','STORE'].includes(name) ? state.regs[rs1] : null;
    const busB: number | null = ['ADD','SUB','AND','XOR','OR'].includes(name) ? state.regs[rs2] : null;
    const decChanged: string[] = [];
    if (busA !== null) decChanged.push('bus_a');
    if (busB !== null) decChanged.push('bus_b');
    steps.push(makeStep(steps.length, `Cycle ${cycle + 1} Decode: ${instrText(decode, profile)}`,
      stateDict(copyState(state), instr, decode, busA, busB), decChanged, 'cpu.decode'));

    const prevRegs = [...state.regs];
    const prevRam  = [...state.ram];
    let busC: number | null = null;
    let explKey = 'cpu.execute.alu';

    state.pc = (pc + 1) & PC_MASK;

    if (name === 'MOV') {
      busC = state.regs[rs1]; state.regs[rd] = busC; state.zero = busC === 0;
    } else if (name === 'ADD') {
      const full = state.regs[rs1] + state.regs[rs2];
      state.carry = (full & (1 << 4)) !== 0;
      busC = full & DATA_MASK; state.regs[rd] = busC; state.zero = busC === 0;
    } else if (name === 'SUB') {
      busC = ((state.regs[rs1] - state.regs[rs2]) & DATA_MASK);
      state.regs[rd] = busC; state.zero = busC === 0; state.carry = false;
    } else if (name === 'AND') {
      busC = (state.regs[rs1] & state.regs[rs2]) & DATA_MASK;
      state.regs[rd] = busC; state.zero = busC === 0; state.carry = false;
    } else if (name === 'XOR') {
      busC = (state.regs[rs1] ^ state.regs[rs2]) & DATA_MASK;
      state.regs[rd] = busC; state.zero = busC === 0; state.carry = false;
    } else if (name === 'NOT') {
      busC = (~state.regs[rs1]) & DATA_MASK;
      state.regs[rd] = busC; state.zero = busC === 0; state.carry = false;
    } else if (name === 'OR') {
      busC = (state.regs[rs1] | state.regs[rs2]) & DATA_MASK;
      state.regs[rd] = busC; state.zero = busC === 0; state.carry = false;
    } else if (name === 'MOVI') {
      busC = decode.imm4; state.regs[rd] = busC; state.zero = busC === 0;
      explKey = 'cpu.execute.movi';
    } else if (name === 'LOAD') {
      busC = state.ram[decode.addr]; state.regs[rd] = busC; state.zero = busC === 0;
      explKey = 'cpu.execute.load';
    } else if (name === 'STORE') {
      state.ram[decode.addr] = state.regs[rs1];
      explKey = 'cpu.execute.store';
    } else if (name === 'BRANCH') {
      state.pc = decode.addr; explKey = 'cpu.execute.branch';
    } else if (name === 'BRANCHC') {
      const cond = decode.cond;
      const taken = (cond === 'ZERO' && state.zero) || (cond === 'NONZERO' && !state.zero) || (cond === 'CARRY' && state.carry);
      if (taken) state.pc = decode.addr;
      explKey = 'cpu.execute.branchc';
    } else if (name === 'HALT') {
      state.halted = true; explKey = 'cpu.halt';
    }

    const execChanged: string[] = ['pc'];
    if (state.regs.some((v, i) => v !== prevRegs[i])) execChanged.push('regs');
    if (state.ram.some((v, i) => v !== prevRam[i])) execChanged.push('ram');
    if (busC !== null) execChanged.push('bus_c');
    if (state.zero !== fetchState.zero) execChanged.push('zero');
    if (state.carry !== fetchState.carry) execChanged.push('carry');
    if (state.halted) execChanged.push('halt');

    const execBusA = name === 'STORE' ? state.regs[rs1] : busA;
    steps.push(makeStep(steps.length, `Cycle ${cycle + 1} Execute: ${instrText(decode, profile)}`,
      stateDict(state, instr, decode, execBusA, busB, busC), execChanged, explKey));

    cycle++;
  }

  return { version: 1, domain: 'cpu', steps };
}

// ---------------------------------------------------------------------------
// Checker
// ---------------------------------------------------------------------------

export function checkCpu(spec: Record<string, unknown>, answer: unknown): Verdict {
  function verd(correct: boolean, partial: number, first: number | null, cat: string | null): Verdict {
    return { correct, partial_credit: partial, first_wrong_position: first, error_category: correct ? null : cat };
  }

  if (typeof answer !== 'object' || Array.isArray(answer) || answer === null) {
    return verd(false, 0, null, 'invalid_format');
  }
  const ans = answer as Record<string, unknown>;

  let trace: StepTrace;
  try {
    trace = cpuTrace(
      String(spec['source'] ?? ''),
      String(spec['profile'] ?? 'A'),
      Boolean(spec['or_enabled'] ?? false),
      Number(spec['max_steps'] ?? 128),
      (spec['initial_ram'] as number[] | null) ?? null,
    );
  } catch {
    return verd(false, 0, null, 'invalid_format');
  }

  const finalState = trace.steps[trace.steps.length - 1].state as Record<string, unknown>;
  const expRegs = finalState['regs'] as string[];
  const expRam  = finalState['ram']  as string[];
  const checkMode = String(spec['check'] ?? 'registers');

  const errors: [number, string][] = [];

  if (checkMode === 'registers' || checkMode === 'both') {
    const regAns = checkMode === 'both' ? (ans['registers'] as Record<string, unknown> ?? ans) : ans;
    for (let i = 0; i < 8; i++) {
      const key = `R${i}`;
      if (key in regAns) {
        const given    = parseInt(String(regAns[key]), 16);
        const expected = parseInt(expRegs[i], 16);
        if (isNaN(given)) return verd(false, 0, null, 'invalid_format');
        if (given !== expected) errors.push([i, 'wrong_register']);
      }
    }
  }

  if (checkMode === 'ram' || checkMode === 'both') {
    const ramAns = checkMode === 'both' ? (ans['ram'] as Record<string, unknown> ?? ans) : ans;
    for (const [addrStr, valStr] of Object.entries(ramAns)) {
      const addr  = parseInt(addrStr, 10);
      const given = parseInt(String(valStr), 16);
      if (isNaN(addr) || isNaN(given)) return verd(false, 0, null, 'invalid_format');
      if (addr < 0 || addr >= 256) return verd(false, 0, null, 'invalid_format');
      if (given !== parseInt(expRam[addr], 16)) errors.push([addr, 'wrong_ram']);
    }
  }

  if (errors.length === 0) return verd(true, 1.0, null, null);
  const partial = Math.max(0, 1 - errors.length / 8);
  return verd(false, partial, errors[0][0], errors[0][1]);
}
