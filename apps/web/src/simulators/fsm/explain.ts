/** One plain sentence per explanation_key for the fsm domain. */
export const explain: Record<string, string> = {
  'fsm.start': 'Load the initial state before any input bit is applied.',
  'fsm.mealy.transition': 'In a Mealy machine, the output is determined immediately by both the current state and the incoming input.',
  'fsm.moore.transition': 'In a Moore machine, the output depends only on the state entered after the clock edge.',
  'fsm.implication.init': 'List every unordered pair of distinct states in the implication table.',
  'fsm.implication.output_check': 'Mark any state pair whose outputs differ for the same input as distinguishable (X).',
  'fsm.implication.propagate': 'Mark any pair whose next-state pair leads to an already-marked distinguishable (X) pair.',
  'fsm.implication.result': 'All remaining unmarked pairs are equivalent and can be merged into a reduced state table.',
};
