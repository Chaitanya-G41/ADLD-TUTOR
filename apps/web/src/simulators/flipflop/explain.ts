/** One plain sentence per explanation_key. This is interface copy; it will move into content later. */
export const explain: Record<string, string> = {
  'flipflop.start': 'The flip-flop starts with Q = 0 and Q\u0305 = 1 before any clock edge arrives.',
  'flipflop.sr.set': 'S = 1 and R = 0: the Set input dominates and Q latches to 1. Characteristic equation: Q\u207a = S + R\u0305Q.',
  'flipflop.sr.reset': 'S = 0 and R = 1: the Reset input dominates and Q clears to 0. Characteristic equation: Q\u207a = S + R\u0305Q.',
  'flipflop.sr.hold': 'S = 0 and R = 0: neither input is asserted, so Q retains its previous value. This is the memory state.',
  'flipflop.sr.invalid': 'S = 1 and R = 1 simultaneously: this violates the constraint S\u00b7R = 0 and the output is indeterminate. This combination is forbidden in SR design.',
  'flipflop.d.capture': 'The D input is captured on the active clock edge and Q follows D exactly. Characteristic equation: Q\u207a = D.',
  'flipflop.jk.set': 'J = 1 and K = 0: the flip-flop sets and Q becomes 1. Characteristic equation: Q\u207a = JQ\u0305 + K\u0305Q.',
  'flipflop.jk.reset': 'J = 0 and K = 1: the flip-flop resets and Q becomes 0. Characteristic equation: Q\u207a = JQ\u0305 + K\u0305Q.',
  'flipflop.jk.hold': 'J = 0 and K = 0: no change. Q holds its current value. Characteristic equation: Q\u207a = JQ\u0305 + K\u0305Q.',
  'flipflop.jk.toggle': 'J = 1 and K = 1: Q toggles to its complement. This eliminates the forbidden state that the SR flip-flop has.',
  'flipflop.t.hold': 'T = 0: the toggle input is not asserted, so Q retains its value. Characteristic equation: Q\u207a = T \u2295 Q.',
  'flipflop.t.toggle': 'T = 1: Q toggles to its complement on each active edge. Characteristic equation: Q\u207a = T \u2295 Q.',
  'flipflop.masterslave': 'The master latch follows the input while the clock is high; the slave captures the master on the falling edge. With J = K = 1, Q toggles exactly once per clock, preventing the race-around condition of a purely level-triggered JK.',
};
