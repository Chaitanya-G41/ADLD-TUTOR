/** One plain sentence per explanation_key for the kmap domain. */
export const explain: Record<string, string> = {
  'kmap.setup': 'Plot the minterms (1), maxterms (0), and don\u2019t-cares (X) onto the Karnaugh map using Gray-code ordering so adjacent cells differ by one bit.',
  'kmap.group': 'Form a rectangular power-of-two group (1, 2, 4, 8, or 16 cells) that wraps around edges and omits changing variables.',
  'kmap.essential': 'This prime implicant covers at least one required cell that no other prime implicant can cover, so it is essential.',
  'kmap.cover': 'Combine all essential prime implicants with the fewest additional prime implicants needed to cover every remaining cell.',
  'kmap.result': 'Read off the simplified Boolean expression from the final cover.',
};
