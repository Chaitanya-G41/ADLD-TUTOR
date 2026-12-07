/** One plain sentence per explanation_key. This is interface copy; it will move into content later. */
export const explain: Record<string, string> = {
  'ieee754.input': 'This is where the conversion starts: the bit pattern when decoding, the number you typed when encoding.',
  'ieee754.sign': 'The sign bit is 0 for positive and 1 for negative. It is set first, and the rest of the work uses the magnitude.',
  'ieee754.normalise': 'Write the magnitude as 1.fraction \u00d7 2^E by moving the binary point. E is the exponent before the bias is added.',
  'ieee754.round': 'Only 23 fraction bits fit (24 significant bits counting the hidden 1). The rest is rounded to the nearest value, and an exact tie goes to the even choice.',
  'ieee754.bias': 'The exponent field stores E + 127, so negative exponents need no sign bit of their own.',
  'ieee754.subnormal': 'Below 2^-126 the number is subnormal: the exponent field is 0, there is no hidden 1, and the value is mantissa \u00d7 2^-149.',
  'ieee754.zero': 'Zero is the one value with an all-zero exponent and mantissa. The sign bit still tells +0 from -0.',
  'ieee754.special': 'An all-ones exponent is reserved. A zero mantissa means infinity and a non-zero mantissa means NaN (not a number). Values too large to represent become infinity.',
  'ieee754.assemble': 'Join the sign, the 8-bit exponent and the 23-bit mantissa into one 32-bit word, shown in binary and in hex.',
  'ieee754.split': 'Cut the 32 bits into 1 sign bit, 8 exponent bits and 23 mantissa bits.',
  'ieee754.classify': 'The exponent field decides the kind of number: all zeros means zero or subnormal, all ones means infinity or NaN, anything else is a normal number.',
  'ieee754.unbias': 'Subtract the bias 127 from the exponent field to get E. Subnormal numbers use a fixed E of -126.',
  'ieee754.hidden_bit': 'Normal numbers have an implied leading 1 before the binary point, so the significand is 1.mantissa. Subnormals use 0.mantissa.',
  'ieee754.value': 'Value = (-1)^sign \u00d7 significand \u00d7 2^E, written here as an exact decimal.',
};
