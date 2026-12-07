/** One plain sentence per explanation_key for the combinational domain. */
export const explain: Record<string, string> = {
  'combinational.setup': 'Load the input signals into the combinational block.',
  'combinational.comparator.bit': 'Compare the corresponding bits of A and B from MSB to LSB until the first differing bit decides magnitude.',
  'combinational.comparator.result': 'Output the final magnitude flags (A > B, A = B, A < B).',
  'combinational.decoder.decode': 'Convert the binary address into its decimal index.',
  'combinational.decoder.result': 'Assert only the single output line matching the decoded address.',
  'combinational.encoder.priority': 'Scan inputs from highest priority index downward to find the first active 1.',
  'combinational.encoder.result': 'Output the binary code of the highest-priority active input and the valid flag.',
  'combinational.mux.pair': 'Pair adjacent minterms (2i, 2i+1) to determine whether each MUX data input is 0, 1, D, or D\u2032.',
  'combinational.mux.result': 'All 8 data inputs (I0\u2013I7) for the 8:1 multiplexer are now determined from the 4-variable function.',
};
