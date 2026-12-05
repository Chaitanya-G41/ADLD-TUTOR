export type RegisterMode = 'ring' | 'johnson' | 'left' | 'right' | 'hold';
export function registerTrace(value: number, mode: RegisterMode, cycles = 8) {
  if (!Number.isInteger(value) || value < 0 || value > 15 || !Number.isInteger(cycles) || cycles < 0 || cycles > 64)
    throw new Error('Expected a 4-bit value and 0–64 cycles');
  if (!['ring', 'johnson', 'left', 'right', 'hold'].includes(mode)) throw new Error('Unknown register mode');
  const steps = [];
  for (let index = 0; index <= cycles; index++) {
    steps.push({ index, label: `Clock ${index}`, state: { Q: value.toString(2).padStart(4, '0') }, changed: index === 0 ? [] : ['Q'], explanation_key: `register.${mode}` });
    value = { ring: ((value << 1) | (value >> 3)) & 15, johnson: ((value << 1) | (1 - (value >> 3))) & 15, left: (value << 1) & 15, right: value >> 1, hold: value }[mode];
  }
  return { version: 1, steps };
}
