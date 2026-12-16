/** One plain sentence per explanation_key for the sequential-networks domain. */
export const explain: Record<string, string> = {
  'seq.start': 'Load the initial state before any clock edge is applied.',
  'seq.mealy.transition': 'In a Mealy machine, output depends on both the current state and the incoming input bit.',
  'seq.moore.transition': 'In a Moore machine, output depends only on the state entered after the clock edge.',
  'seq.reduction.init': 'List every unordered pair of distinct states in the implication table.',
  'seq.reduction.output_check': 'Mark any state pair whose outputs differ for the same input as distinguishable (X).',
  'seq.reduction.propagate': 'Mark any pair whose next-state pair under any input leads to an already-marked distinguishable pair.',
  'seq.reduction.result': 'All remaining unmarked pairs are equivalent and can be merged into a reduced state table.',
  'seq.detect.found': 'The target bit pattern has been detected — output asserts 1.',
  'seq.detect.not_found': 'The target pattern has not yet appeared in the input stream.',
};
