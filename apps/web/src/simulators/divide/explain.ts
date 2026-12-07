/** One plain sentence per explanation_key. This is interface copy; it will move into content later. */
export const explain: Record<string, string> = {
  'divide.start': 'Q holds the dividend and M the divisor. A starts at zero and holds the partial remainder. Quotient bits fill Q from the right as the dividend bits shift out.',
  'divide.shift': 'Shift A and Q left as one register. The top bit of Q moves into A, and a free place opens at the right of Q for the next quotient bit.',
  'divide.subtract': 'Try to take M out of the partial remainder: A = A \u2212 M.',
  'divide.add': 'Non-restoring division: A was negative, so instead of restoring it first, add M this time.',
  'divide.restore': 'A \u2212 M went negative, so M did not fit. Set the quotient bit to 0 and add M back to restore A.',
  'divide.quotient_bit': 'Set the new quotient bit: 1 if A is not negative (M fitted), 0 if it is negative.',
  'divide.final_restore': 'Non-restoring division can finish with a negative remainder. Add M once to correct it.',
  'divide.result': 'Q now holds the quotient and A the remainder.',
};
