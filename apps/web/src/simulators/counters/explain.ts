/** One plain sentence per explanation_key for the counters domain. This is interface copy; it will move into content later. */
export const explain: Record<string, string> = {
  'counters.start':
    'The counter is loaded with its initial value; the first clock edge will produce the first count.',
  'counters.ripple':
    'Each flip-flop is triggered by the output of the one below it, so bits toggle in series from LSB to MSB rather than all at once.',
  'counters.sync':
    'All flip-flops share the same clock line, so every bit that needs to change does so simultaneously on this edge.',
  'counters.mod':
    'The counter advances by one; when it reaches the modulus it resets to zero and asserts carry.',
  'counters.selfc':
    'This state is outside the valid sequence; the combinational feedback forces the counter to a known valid state on the next clock.',
  'counters.selfc.valid':
    'The counter is in a valid state and advances to the next state in the designed sequence.',
  'counters.ic74192.up':
    'The 74192 counts up in BCD; when it reaches 9 it asserts carry and resets to 0 on the next clock.',
  'counters.ic74192.down':
    'The 74192 counts down in BCD; when it reaches 0 it asserts borrow and reloads 9 on the next clock.',
  'counters.carry':
    'The carry output is asserted for one clock period when the counter wraps from its maximum count back to zero.',
  'counters.borrow':
    'The borrow output is asserted for one clock period when the 74192 wraps below zero back to 9.',
};
