/** One plain sentence per explanation_key for the debug-circuit domain. */
export const explain: Record<string, string> = {
  'debug.start': 'Inspect the circuit below — one component is wired incorrectly or has a fault.',
  'debug.observe': 'Compare the actual outputs against the expected truth table for each input combination.',
  'debug.hypothesis': 'Form a hypothesis about which gate or connection is faulty.',
  'debug.test': 'Toggle inputs to confirm or rule out your hypothesis.',
  'debug.fix': 'Identify the faulty component or miswired pin — this is what you would correct on a real bench.',
  'debug.verify': 'All input combinations now produce the expected outputs; the circuit is verified.',
};
