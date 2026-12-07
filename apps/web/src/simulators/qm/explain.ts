/** One plain sentence per explanation_key for the qm domain. */
export const explain: Record<string, string> = {
  'qm.setup': 'Group every minterm and don\u2019t-care by how many 1-bits its binary index contains, ready for the first round of combining.',
  'qm.combine': 'Two terms that differ in exactly one bit position combine into a new term with a dash in that position, covering both originals.',
  'qm.prime': 'This term could not be combined with any neighbour in the previous round, so it is a prime implicant.',
  'qm.chart': 'The prime implicant chart maps each minterm to the prime implicants that cover it, so we can see which are essential.',
  'qm.essential': 'This prime implicant is the only one covering this minterm, so it must appear in every minimum cover.',
  'qm.cover': 'After selecting all essential prime implicants, any remaining uncovered minterms are handled by the cheapest available prime implicant.',
  'qm.result': 'All minterms are now covered and no redundant term remains, giving the minimal sum-of-products expression.',
};
