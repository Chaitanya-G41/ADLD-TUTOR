import type { StepTrace, TraceStep } from './trace';

export type RegisterMode = 'ring' | 'johnson' | 'left' | 'right' | 'hold';
export type ShiftDirection = 'right' | 'left';

/**
 * Generate a versioned step trace for a 4-bit universal shift register / counter.
 * Trainer-kit convention: 'right' shifts Q3 -> Q0 (LSB feeds back to MSB for ring/johnson).
 */
export function registerTrace(
  value: number,
  mode: RegisterMode,
  cycles = 8,
  direction: ShiftDirection = 'right',
): StepTrace {
  if (!Number.isInteger(value) || value < 0 || value > 15 || !Number.isInteger(cycles) || cycles < 0 || cycles > 64) {
    throw new Error('Expected a 4-bit value and 0–64 cycles');
  }
  if (!['ring', 'johnson', 'left', 'right', 'hold'].includes(mode)) {
    throw new Error('Unknown register mode');
  }
  if (direction !== 'right' && direction !== 'left') {
    throw new Error('Unknown shift direction');
  }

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
