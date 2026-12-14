/** One plain sentence per explanation_key for the icbench simulator. */
export const explain: Record<string, string> = {
  'ics.output': 'The chip evaluates all inputs and produces the correct outputs.',
  'ics.unpowered': 'The chip has no Vcc or GND connection and cannot operate; outputs are undefined.',
  'ics.floating_input': 'At least one input pin has no connection; TTL logic treats floating inputs as logic 1.',
  'ics.invalid_state': 'The input combination is forbidden by the chip specification and the output is indeterminate.',
};
