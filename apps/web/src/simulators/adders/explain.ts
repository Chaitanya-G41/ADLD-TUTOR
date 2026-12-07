/** One plain sentence per explanation_key for the adders domain. */
export const explain: Record<string, string> = {
  'adders.setup': 'Load the two 4-bit operands A and B and the initial carry-in Cin.',
  'adders.rca.bit': 'Compute one full-adder stage: the carry ripples sequentially from the previous stage.',
  'adders.rca.result': 'All 4 ripple-carry stages have finished after 9 gate delays.',
  'adders.cla.gp': 'Compute generate (Gi = Ai AND Bi) and propagate (Pi = Ai XOR Bi) for all 4 bits simultaneously.',
  'adders.cla.carry': 'Compute all carries C1–C4 in parallel using two-level lookahead logic instead of waiting for ripple.',
  'adders.cla.sum': 'Compute all 4 sum bits Si = Pi XOR Ci in parallel.',
  'adders.cla.result': 'The carry-lookahead adder finishes in 4 gate delays.',
  'adders.compare': 'Compare the ripple-carry adder (9 gate delays) against the carry-lookahead adder (4 gate delays).',
};
