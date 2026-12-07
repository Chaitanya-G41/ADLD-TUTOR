/** One plain sentence per explanation_key. This is interface copy; it will move into content later. */
export const explain: Record<string, string> = {
  'multiply.start': 'M holds the multiplicand and Q the multiplier. A starts at zero and collects the running sum.',
  'multiply.unsigned.add': 'The lowest multiplier bit, Q0, is 1, so this cycle contributes a copy of the multiplicand. Add M to A. C catches any carry.',
  'multiply.unsigned.skip': 'Q0 is 0, so this cycle contributes nothing. Go straight to the shift.',
  'multiply.shift': 'Shift the registers right together. The next multiplier bit moves into Q0, and the low bit of A moves into Q, where the product builds up.',
  'multiply.booth.add': 'The pair 01 is the end of a run of 1s in the multiplier, so add M.',
  'multiply.booth.subtract': 'The pair 10 is the start of a run of 1s, so subtract M. A whole run of 1s costs one subtraction and one addition instead of many additions.',
  'multiply.booth.skip': '00 is inside a run of zeros and 11 is inside a run of ones, so nothing is added or subtracted.',
  'multiply.bitpair.recode': 'Each overlapping group of three multiplier bits is read as one digit from \u22122 to +2. Two bits are handled per step, so about half as many additions are needed.',
  'multiply.bitpair.partial': 'Multiply M by the digit, shift it left to the position of its pair, and add it to the running total P.',
  'multiply.product': 'The product is complete. For shift-and-add and Booth it sits in A and Q joined together, twice as wide as the operands.',
};
