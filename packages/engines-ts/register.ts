import type { StepTrace, TraceStep } from './trace';

export type RegisterMode =
  | 'ring'
  | 'johnson'
  | 'left'
  | 'right'
  | 'hold'
  | 'siso'
  | 'sipo'
  | 'piso'
  | 'pipo'
  | 'universal';

export type ShiftDirection = 'right' | 'left';

export interface UniversalOp {
  op: 'hold' | 'right' | 'left' | 'load';
  serial_in?: number;
  data?: number;
}

const LEGACY_MODES = ['ring', 'johnson', 'left', 'right', 'hold'];
const EXTENDED_MODES = ['siso', 'sipo', 'piso', 'pipo', 'universal'];

function parseSerialBits(serialIn: number | string | number[], cycles: number): number[] {
  if (typeof serialIn === 'number') {
    if (!Number.isInteger(serialIn) || (serialIn !== 0 && serialIn !== 1)) {
      throw new Error('serial_in integer must be 0 or 1');
    }
    return Array.from({ length: cycles }, () => serialIn);
  }
  if (typeof serialIn === 'string') {
    if (!serialIn || /[^01]/.test(serialIn)) {
      throw new Error('serial_in string must be non-empty binary');
    }
    const bits = serialIn.split('').map(Number);
    return Array.from({ length: cycles }, (_, i) => (i < bits.length ? bits[i] : 0));
  }
  if (Array.isArray(serialIn)) {
    const bits = serialIn.map((item) => {
      if (typeof item !== 'number' || !Number.isInteger(item) || (item !== 0 && item !== 1)) {
        throw new Error('serial_in list items must be 0 or 1');
      }
      return item;
    });
    return Array.from({ length: cycles }, (_, i) => (i < bits.length ? bits[i] : 0));
  }
  throw new Error('serial_in must be 0/1, a binary string, or a list of 0/1');
}

/**
 * Generate a versioned step trace for a 4-bit shift register, universal register, or counter.
 * Trainer-kit convention: 'right' shifts Q3 -> Q0 (LSB feeds back to MSB for ring/johnson).
 */
export function registerTrace(
  value: number,
  mode: RegisterMode,
  cycles = 8,
  direction: ShiftDirection = 'right',
  serialIn: number | string | number[] = 0,
  operations: UniversalOp[] | null = null,
): StepTrace {
  if (!Number.isInteger(value) || value < 0 || value > 15 || !Number.isInteger(cycles) || cycles < 0 || cycles > 64) {
    throw new Error('Expected a 4-bit value and 0–64 cycles');
  }
  if (!LEGACY_MODES.includes(mode) && !EXTENDED_MODES.includes(mode)) {
    throw new Error('Unknown register mode');
  }
  if (direction !== 'right' && direction !== 'left') {
    throw new Error('Unknown shift direction');
  }

  if (LEGACY_MODES.includes(mode)) {
    const steps: TraceStep[] = [];
    for (let index = 0; index <= cycles; index++) {
      steps.push({
        index,
        label: `Clock ${index}`,
        state: { Q: value.toString(2).padStart(4, '0') },
        changed: index === 0 ? [] : ['Q'],
        explanation_key: `register.${mode}`,
      });

      const shiftRight = value >> 1;
      const shiftLeft = (value << 1) & 15;
      const rotateRight = shiftRight | ((value & 1) << 3);
      const rotateLeft = shiftLeft | (value >> 3);

      if (mode === 'ring') {
        value = direction === 'right' ? rotateRight : rotateLeft;
      } else if (mode === 'johnson') {
        value =
          direction === 'right'
            ? shiftRight | ((1 - (value & 1)) << 3)
            : shiftLeft | (1 - (value >> 3));
      } else if (mode === 'left') {
        value = shiftLeft;
      } else if (mode === 'right') {
        value = shiftRight;
      }
    }
    return { version: 1, domain: 'register', steps };
  }

  if (mode === 'universal') {
    const ops: UniversalOp[] = operations !== null ? operations : Array.from({ length: cycles }, () => ({ op: 'hold' }));
    if (!Array.isArray(ops) || ops.length === 0) {
      throw new Error('operations must be a non-empty list for universal mode');
    }
    const steps: TraceStep[] = [
      {
        index: 0,
        label: 'Clock 0: Initial state',
        state: { Q: value.toString(2).padStart(4, '0'), op: 'init', S1S0: '00' },
        changed: [],
        explanation_key: 'register.universal.init',
      },
    ];
    ops.forEach((stepOp, i) => {
      const idx = i + 1;
      if (!stepOp || typeof stepOp !== 'object' || !('op' in stepOp)) {
        throw new Error('Each universal operation must be a dict with "op"');
      }
      const op = stepOp.op;
      const prevQ = value.toString(2).padStart(4, '0');
      let s1s0: string;
      let label: string;
      if (op === 'hold') {
        s1s0 = '00';
        label = `Clock ${idx}: Hold (S1S0=00)`;
      } else if (op === 'right') {
        s1s0 = '01';
        const sin = Number(stepOp.serial_in ?? 0);
        if (sin !== 0 && sin !== 1) throw new Error('serial_in must be 0 or 1');
        value = (value >> 1) | (sin << 3);
        label = `Clock ${idx}: Shift right, serial_in=${sin} (S1S0=01)`;
      } else if (op === 'left') {
        s1s0 = '10';
        const sin = Number(stepOp.serial_in ?? 0);
        if (sin !== 0 && sin !== 1) throw new Error('serial_in must be 0 or 1');
        value = ((value << 1) & 15) | sin;
        label = `Clock ${idx}: Shift left, serial_in=${sin} (S1S0=10)`;
      } else if (op === 'load') {
        s1s0 = '11';
        const loadVal = stepOp.data ?? 0;
        if (typeof loadVal !== 'number' || !Number.isInteger(loadVal) || loadVal < 0 || loadVal > 15) {
          throw new Error('load data must be 0–15');
        }
        value = loadVal;
        label = `Clock ${idx}: Parallel load ${value.toString(2).padStart(4, '0')} (S1S0=11)`;
      } else {
        throw new Error('Universal op must be hold, right, left, or load');
      }

      const newQ = value.toString(2).padStart(4, '0');
      const changed = ['op', 'S1S0'];
      if (newQ !== prevQ) changed.unshift('Q');
      steps.push({
        index: idx,
        label,
        state: { Q: newQ, op, S1S0: s1s0 },
        changed,
        explanation_key: `register.universal.${op}`,
      });
    });
    return { version: 1, domain: 'register', steps };
  }

  // SISO, SIPO, PISO, PIPO
  const serialBits = parseSerialBits(serialIn, cycles);
  let serialOut = direction === 'right' ? String(value & 1) : String((value >> 3) & 1);
  const steps: TraceStep[] = [
    {
      index: 0,
      label: `Clock 0: ${mode.toUpperCase()} start`,
      state: { Q: value.toString(2).padStart(4, '0'), serial_out: serialOut },
      changed: [],
      explanation_key: `register.${mode}`,
    },
  ];
  for (let idx = 1; idx <= cycles; idx++) {
    const prevQ = value.toString(2).padStart(4, '0');
    const prevOut = serialOut;
    if (mode === 'pipo') {
      serialOut = direction === 'right' ? String(value & 1) : String((value >> 3) & 1);
    } else if (mode === 'piso') {
      if (direction === 'right') {
        serialOut = String(value & 1);
        value = value >> 1;
      } else {
        serialOut = String((value >> 3) & 1);
        value = (value << 1) & 15;
      }
    } else {
      const bitIn = serialBits[idx - 1];
      if (direction === 'right') {
        serialOut = String(value & 1);
        value = (value >> 1) | (bitIn << 3);
      } else {
        serialOut = String((value >> 3) & 1);
        value = ((value << 1) & 15) | bitIn;
      }
    }
    const newQ = value.toString(2).padStart(4, '0');
    const changed: string[] = [];
    if (newQ !== prevQ) changed.push('Q');
    if (serialOut !== prevOut) changed.push('serial_out');
    steps.push({
      index: idx,
      label: `Clock ${idx}: ${mode.toUpperCase()} Q=${newQ}`,
      state: { Q: newQ, serial_out: serialOut },
      changed,
      explanation_key: `register.${mode}`,
    });
  }
  return { version: 1, domain: 'register', steps };
}
