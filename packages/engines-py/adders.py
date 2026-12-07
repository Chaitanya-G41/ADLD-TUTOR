"""Domain: adders. 4-bit ripple-carry adder vs carry-lookahead adder.
Generate (G_i = A_i AND B_i), propagate (P_i = A_i XOR B_i), carry chain, gate-delay comparison.

explanation_keys emitted:
  adders.setup            operands loaded
  adders.rca.bit          one full adder computed (ripple-carry)
  adders.rca.result       final sum and carry-out (ripple-carry)
  adders.cla.gp           G and P computed for each bit in parallel
  adders.cla.carry        carry-lookahead carry terms computed
  adders.cla.sum          sum bits computed in parallel
  adders.cla.result       final sum and carry-out (CLA)
  adders.compare          gate delay comparison between RCA and CLA

error_category values from check_adders:
  wrong_sum           sum bits are incorrect
  wrong_carry         carry-out is wrong
  wrong_generate      G bits are wrong
  wrong_propagate     P bits are wrong
  wrong_delay         gate delay count is wrong
  invalid_format      cannot parse input
"""

from grading import verdict

ADDERS = ('rca', 'cla', 'compare')
BITS = 4
# Gate-delay constants
RCA_DELAY = 2 * BITS + 1   # 9  (2 delays per FA carry, +1 for final sum XOR)
CLA_DELAY = 4               # 1 (GP) + 2 (carry lookahead AND-OR) + 1 (sum XOR)


def _bits4(value):
    """Return MSB-first 4-bit string for a 4-bit unsigned value."""
    return format(value & 0xF, '04b')


def _bit_at(bits_str, position):
    """Return the bit character at bit *position* (0=LSB) from an MSB-first 4-bit string."""
    return bits_str[BITS - 1 - position]


def _validate(A, B, cin, adder):
    if adder not in ADDERS:
        raise ValueError(f"adder must be one of {', '.join(ADDERS)}")
    if not isinstance(cin, int) or isinstance(cin, bool) or cin not in (0, 1):
        raise ValueError('cin must be 0 or 1')
    for name, value in (('A', A), ('B', B)):
        if not isinstance(value, int) or isinstance(value, bool) or not 0 <= value <= 15:
            raise ValueError(f'{name} must be an integer from 0 to 15')


class _Steps:
    def __init__(self, state):
        self.state = state
        self.steps = []

    def add(self, label, key, changed, note=None):
        step = dict(
            index=len(self.steps),
            label=label,
            state=dict(self.state),
            changed=list(changed),
            explanation_key=key,
        )
        if note:
            step['note'] = note
        self.steps.append(step)


def adders_trace(A, B, cin=0, adder='rca'):
    """Return a step trace for 4-bit addition of A and B with carry-in cin.

    adder: 'rca' (ripple-carry), 'cla' (carry-lookahead), or 'compare' (both + delay).
    """
    _validate(A, B, cin, adder)
    if adder == 'rca':
        steps = _rca(A, B, cin)
    elif adder == 'cla':
        steps = _cla(A, B, cin)
    else:
        steps = _compare(A, B, cin)
    return {'version': 1, 'domain': 'adders', 'steps': steps}


# ---------------------------------------------------------------------------
# Ripple-carry adder
# ---------------------------------------------------------------------------

def _rca(A, B, cin):
    a_str = _bits4(A)
    b_str = _bits4(B)
    cin_str = str(cin)

    # carry_chain[i] is the carry INTO bit i; starts unknown for bits 1-3
    carry_chain = [cin_str, '?', '?', '?']

    s = _Steps(dict(
        A=a_str, B=b_str, cin=cin_str, adder='rca',
        sum=None, cout=None,
    ))
    s.add(
        f'Load A = {A} ({a_str}) and B = {B} ({b_str}), carry-in = {cin}',
        'adders.setup', [],
    )

    sum_bits = ['?', '?', '?', '?']   # index = bit position (0=LSB)
    carry = cin

    for bit in range(BITS):   # bit 0 (LSB) to bit 3 (MSB)
        a_i = int(_bit_at(a_str, bit))
        b_i = int(_bit_at(b_str, bit))
        sum_i = a_i ^ b_i ^ carry
        cout_i = (a_i & b_i) | (a_i & carry) | (b_i & carry)

        sum_bits[bit] = str(sum_i)
        carry_chain[bit] = str(carry)   # confirm carry into this bit
        # carry out of this bit goes into next bit (if it exists)
        next_carry_str = str(cout_i)

        s.state['bit'] = bit
        s.state['a_i'] = str(a_i)
        s.state['b_i'] = str(b_i)
        s.state['cin_i'] = str(carry)
        s.state['sum_i'] = str(sum_i)
        s.state['cout_i'] = next_carry_str
        s.state['carry_chain'] = list(carry_chain)
        # sum so far — unknown bits shown as '?'
        # Build MSB-first partial sum string
        partial = ''.join(sum_bits[BITS - 1 - k] for k in range(BITS))
        s.state['partial_sum'] = partial

        changed = ['bit', 'a_i', 'b_i', 'cin_i', 'sum_i', 'cout_i', 'carry_chain', 'partial_sum']
        s.add(
            f'Bit {bit}: {a_i} + {b_i} + carry {carry} = sum {sum_i}, carry-out {cout_i}',
            'adders.rca.bit',
            changed,
        )

        carry = cout_i
        # update carry_chain for next bit (if present)
        if bit + 1 < BITS:
            carry_chain[bit + 1] = next_carry_str

    # Assemble final sum (MSB first)
    sum_str = ''.join(str(sum_bits[BITS - 1 - k]) for k in range(BITS))
    cout_str = str(carry)

    s.state['A'] = a_str
    s.state['B'] = b_str
    s.state['cin'] = cin_str
    s.state['sum'] = sum_str
    s.state['cout'] = cout_str
    s.state['gate_delay'] = RCA_DELAY
    # clean up per-bit state keys that are not part of the result
    for key in ('bit', 'a_i', 'b_i', 'cin_i', 'sum_i', 'cout_i', 'carry_chain', 'partial_sum'):
        s.state.pop(key, None)
    s.add(
        f'RCA result: {A} + {B} + cin {cin} = {int(sum_str, 2)} (sum={sum_str}, cout={cout_str}), gate delay = {RCA_DELAY}',
        'adders.rca.result',
        ['sum', 'cout', 'gate_delay'],
    )
    return s.steps


# ---------------------------------------------------------------------------
# Carry-lookahead adder
# ---------------------------------------------------------------------------

def _cla(A, B, cin):
    a_str = _bits4(A)
    b_str = _bits4(B)
    cin_str = str(cin)

    s = _Steps(dict(
        A=a_str, B=b_str, cin=cin_str, adder='cla',
        G=None, P=None, carries=None, sum=None, cout=None,
    ))
    s.add(
        f'Load A = {A} ({a_str}) and B = {B} ({b_str}), carry-in = {cin}',
        'adders.setup', [],
    )

    # Compute G_i and P_i for each bit (index 0 = LSB)
    G = [None] * BITS
    P = [None] * BITS
    for i in range(BITS):
        a_i = int(_bit_at(a_str, i))
        b_i = int(_bit_at(b_str, i))
        G[i] = a_i & b_i        # generate
        P[i] = a_i ^ b_i        # propagate

    # Store as lists of '0'/'1' strings, index 0 = LSB
    G_str = [str(g) for g in G]
    P_str = [str(p) for p in P]

    s.state['G'] = G_str
    s.state['P'] = P_str
    s.add(
        'Compute generate G_i = A_i AND B_i and propagate P_i = A_i XOR B_i for all 4 bits in parallel',
        'adders.cla.gp',
        ['G', 'P'],
    )

    # CLA carry equations (all computed simultaneously):
    # C0 = cin
    # C1 = G0 + P0·C0
    # C2 = G1 + P1·G0 + P1·P0·C0
    # C3 = G2 + P2·G1 + P2·P1·G0 + P2·P1·P0·C0
    # C4 = G3 + P3·G2 + P3·P2·G1 + P3·P2·P1·G0 + P3·P2·P1·P0·C0
    c0 = cin
    c1 = G[0] | (P[0] & c0)
    c2 = G[1] | (P[1] & G[0]) | (P[1] & P[0] & c0)
    c3 = G[2] | (P[2] & G[1]) | (P[2] & P[1] & G[0]) | (P[2] & P[1] & P[0] & c0)
    c4 = (G[3] | (P[3] & G[2]) | (P[3] & P[2] & G[1]) |
          (P[3] & P[2] & P[1] & G[0]) | (P[3] & P[2] & P[1] & P[0] & c0))

    carries = [c0, c1, c2, c3, c4]   # C0..C4; C_i is carry INTO bit i; C4 is carry-out
    carries_str = [str(c) for c in carries]

    s.state['carries'] = carries_str
    s.add(
        'Compute all carry terms simultaneously using CLA equations: C1..C4 from G, P and C0',
        'adders.cla.carry',
        ['carries'],
    )

    # S_i = P_i XOR C_i
    sum_bits = [P[i] ^ carries[i] for i in range(BITS)]
    # Build MSB-first sum string
    sum_str = ''.join(str(sum_bits[BITS - 1 - k]) for k in range(BITS))
    cout_str = str(c4)

    s.state['sum'] = sum_str
    s.state['cout'] = cout_str
    s.add(
        f'Compute sum bits S_i = P_i XOR C_i for all bits in parallel: sum = {sum_str}',
        'adders.cla.sum',
        ['sum', 'cout'],
    )

    s.state['gate_delay'] = CLA_DELAY
    s.add(
        f'CLA result: {A} + {B} + cin {cin} = {int(sum_str, 2)} (sum={sum_str}, cout={cout_str}), gate delay = {CLA_DELAY}',
        'adders.cla.result',
        ['gate_delay'],
    )
    return s.steps


# ---------------------------------------------------------------------------
# Compare: RCA steps then CLA steps then delay comparison
# ---------------------------------------------------------------------------

def _compare(A, B, cin):
    a_str = _bits4(A)
    b_str = _bits4(B)
    cin_str = str(cin)

    s = _Steps(dict(
        A=a_str, B=b_str, cin=cin_str, adder='compare',
        sum=None, cout=None,
        rca_delay=None, cla_delay=None, speedup=None,
    ))
    s.add(
        f'Load A = {A} ({a_str}) and B = {B} ({b_str}), carry-in = {cin}',
        'adders.setup', [],
    )

    # --- RCA phase ---
    carry_chain = [cin_str, '?', '?', '?']
    sum_bits_rca = ['?', '?', '?', '?']
    carry = cin

    for bit in range(BITS):
        a_i = int(_bit_at(a_str, bit))
        b_i = int(_bit_at(b_str, bit))
        sum_i = a_i ^ b_i ^ carry
        cout_i = (a_i & b_i) | (a_i & carry) | (b_i & carry)

        sum_bits_rca[bit] = str(sum_i)
        carry_chain[bit] = str(carry)
        next_carry_str = str(cout_i)

        s.state['phase'] = 'rca'
        s.state['bit'] = bit
        s.state['a_i'] = str(a_i)
        s.state['b_i'] = str(b_i)
        s.state['cin_i'] = str(carry)
        s.state['sum_i'] = str(sum_i)
        s.state['cout_i'] = next_carry_str
        s.state['carry_chain'] = list(carry_chain)
        partial = ''.join(sum_bits_rca[BITS - 1 - k] for k in range(BITS))
        s.state['partial_sum'] = partial

        changed = ['phase', 'bit', 'a_i', 'b_i', 'cin_i', 'sum_i', 'cout_i', 'carry_chain', 'partial_sum']
        s.add(
            f'RCA bit {bit}: {a_i} + {b_i} + carry {carry} = sum {sum_i}, carry-out {cout_i}',
            'adders.rca.bit',
            changed,
        )

        carry = cout_i
        if bit + 1 < BITS:
            carry_chain[bit + 1] = next_carry_str

    rca_sum_str = ''.join(str(sum_bits_rca[BITS - 1 - k]) for k in range(BITS))
    rca_cout = carry

    # --- CLA phase ---
    G = [None] * BITS
    P = [None] * BITS
    for i in range(BITS):
        a_i = int(_bit_at(a_str, i))
        b_i = int(_bit_at(b_str, i))
        G[i] = a_i & b_i
        P[i] = a_i ^ b_i

    G_str = [str(g) for g in G]
    P_str = [str(p) for p in P]

    # Clean per-bit keys before CLA steps
    for key in ('phase', 'bit', 'a_i', 'b_i', 'cin_i', 'sum_i', 'cout_i', 'carry_chain', 'partial_sum'):
        s.state.pop(key, None)

    s.state['G'] = G_str
    s.state['P'] = P_str
    s.state['phase'] = 'cla'
    s.add(
        'CLA: compute generate G_i = A_i AND B_i and propagate P_i = A_i XOR B_i for all bits in parallel',
        'adders.cla.gp',
        ['G', 'P', 'phase'],
    )

    c0 = cin
    c1 = G[0] | (P[0] & c0)
    c2 = G[1] | (P[1] & G[0]) | (P[1] & P[0] & c0)
    c3 = G[2] | (P[2] & G[1]) | (P[2] & P[1] & G[0]) | (P[2] & P[1] & P[0] & c0)
    c4 = (G[3] | (P[3] & G[2]) | (P[3] & P[2] & G[1]) |
          (P[3] & P[2] & P[1] & G[0]) | (P[3] & P[2] & P[1] & P[0] & c0))

    carries = [c0, c1, c2, c3, c4]
    carries_str = [str(c) for c in carries]

    s.state['carries'] = carries_str
    s.add(
        'CLA: compute all carry terms simultaneously using CLA equations',
        'adders.cla.carry',
        ['carries'],
    )

    sum_bits_cla = [P[i] ^ carries[i] for i in range(BITS)]
    cla_sum_str = ''.join(str(sum_bits_cla[BITS - 1 - k]) for k in range(BITS))
    cla_cout = c4

    s.state['sum'] = cla_sum_str
    s.state['cout'] = str(cla_cout)
    s.add(
        f'CLA: compute sum bits S_i = P_i XOR C_i in parallel: sum = {cla_sum_str}',
        'adders.cla.sum',
        ['sum', 'cout'],
    )

    # Both should agree
    assert rca_sum_str == cla_sum_str and rca_cout == cla_cout

    speedup = round(RCA_DELAY / CLA_DELAY, 2)
    s.state['rca_delay'] = RCA_DELAY
    s.state['cla_delay'] = CLA_DELAY
    s.state['speedup'] = f'{speedup}x'
    s.state['sum'] = cla_sum_str
    s.state['cout'] = str(cla_cout)
    # Remove intermediate CLA phase state
    for key in ('phase', 'G', 'P', 'carries'):
        s.state.pop(key, None)
    s.add(
        f'Gate-delay comparison: RCA = {RCA_DELAY} delays, CLA = {CLA_DELAY} delays, speedup = {speedup}x',
        'adders.compare',
        ['rca_delay', 'cla_delay', 'speedup'],
    )
    return s.steps


# ---------------------------------------------------------------------------
# Checker
# ---------------------------------------------------------------------------

def check_adders(spec, answer):
    """spec: {A, B, cin, adder}; answer: dict with 'sum' and/or 'cout' and/or other fields."""
    try:
        A = int(spec['A'])
        B = int(spec['B'])
        cin = int(spec['cin'])
        adder = spec['adder']
    except (KeyError, TypeError, ValueError):
        return verdict(False, 0, None, 'invalid_format')

    try:
        _validate(A, B, cin, adder)
    except ValueError:
        return verdict(False, 0, None, 'invalid_format')

    if not isinstance(answer, dict):
        return verdict(False, 0, None, 'invalid_format')

    trace = adders_trace(A, B, cin, adder)
    last = trace['steps'][-1]['state']

    # Check sum
    if 'sum' in answer:
        try:
            given_sum = str(answer['sum']).strip()
            if len(given_sum) != BITS or not all(c in '01' for c in given_sum):
                return verdict(False, 0, None, 'invalid_format')
            if given_sum != last['sum']:
                return verdict(False, 0, None, 'wrong_sum')
        except (TypeError, ValueError):
            return verdict(False, 0, None, 'invalid_format')

    # Check carry-out
    if 'cout' in answer:
        try:
            given_cout = str(answer['cout']).strip()
            if given_cout not in ('0', '1'):
                return verdict(False, 0, None, 'invalid_format')
            if given_cout != last['cout']:
                return verdict(False, 0, None, 'wrong_carry')
        except (TypeError, ValueError):
            return verdict(False, 0, None, 'invalid_format')

    # For CLA: check G / P (from adders.cla.gp step)
    if 'G' in answer or 'P' in answer:
        gp_step = next((st for st in trace['steps'] if st['explanation_key'] == 'adders.cla.gp'), None)
        if gp_step is None:
            return verdict(False, 0, None, 'invalid_format')
        if 'G' in answer:
            try:
                given_g = [str(x) for x in answer['G']]
                if given_g != gp_step['state']['G']:
                    return verdict(False, 0, None, 'wrong_generate')
            except (TypeError, ValueError):
                return verdict(False, 0, None, 'invalid_format')
        if 'P' in answer:
            try:
                given_p = [str(x) for x in answer['P']]
                if given_p != gp_step['state']['P']:
                    return verdict(False, 0, None, 'wrong_propagate')
            except (TypeError, ValueError):
                return verdict(False, 0, None, 'invalid_format')

    # Check gate delay
    if 'gate_delay' in answer:
        try:
            given_delay = int(answer['gate_delay'])
        except (TypeError, ValueError):
            return verdict(False, 0, None, 'invalid_format')
        expected_delay = last.get('gate_delay') or last.get('rca_delay')
        if given_delay != expected_delay:
            return verdict(False, 0, None, 'wrong_delay')

    return verdict(True, 1.0, None, None)
