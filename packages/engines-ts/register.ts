export type RegisterMode = 'ring' | 'johnson' | 'left' | 'right' | 'hold';
export type ShiftDirection = 'right' | 'left';
export function registerTrace(value: number, mode: RegisterMode, cycles = 8, direction: ShiftDirection = 'right') {
  if (!Number.isInteger(value) || value < 0 || value > 15 || !Number.isInteger(cycles) || cycles < 0 || cycles > 64)
    throw new Error('Expected a 4-bit value and 0–64 cycles');
  if (!['ring', 'johnson', 'left', 'right', 'hold'].includes(mode)) throw new Error('Unknown register mode');
  const steps = [];
  for (let index = 0; index <= cycles; index++) {
    steps.push({ index, label: `Clock ${index}`, state: { Q: value.toString(2).padStart(4, '0') }, changed: index === 0 ? [] : ['Q'], explanation_key: `register.${mode}` });
    const right = (value >> 1) | ((value & 1) << 3);
    const left = ((value << 1) | (value >> 3)) & 15;
    value = mode === 'ring' ? (direction === 'right' ? right : left) : mode === 'johnson' ? (direction === 'right' ? ((value >> 1) | ((1 - (value & 1)) << 3)) : ((value << 1) | (1 - (value >> 3))) & 15) : mode === 'left' ? left : mode === 'right' ? right : value;
  }
  return { version: 1, steps };
}
