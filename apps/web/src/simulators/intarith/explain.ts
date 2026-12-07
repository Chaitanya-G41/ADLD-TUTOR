/** One plain sentence per explanation_key. This is interface copy; it will move into content later. */
export const explain: Record<string, string> = {
  'intarith.operands': 'Both numbers are written in two\u2019s complement using the same number of bits.',
  'intarith.invert': 'To subtract, flip every bit of B. This is the one\u2019s complement of B.',
  'intarith.carry_in': 'Adding 1 to the flipped bits gives the two\u2019s complement, so A \u2212 B becomes A + (\u2212B). Feed the 1 in as the carry into the lowest bit.',
  'intarith.add_bit': 'Add one column: the two bits plus the carry coming in. The sum bit stays in this column and the carry moves to the next one.',
  'intarith.overflow': 'Signed overflow happens when the carry into the sign bit differs from the carry out of it. It means the true answer does not fit in this many bits.',
  'intarith.read_digits': 'Read the number in its own base to find its value in decimal.',
  'intarith.divide': 'Divide by the target base. The remainder is the next digit, starting from the right.',
  'intarith.result': 'The remainders, read from the last to the first, are the digits of the answer.',
};
