"""Domain: ics. Deterministic behavioural models for 17 TTL 74xx DIP chips.

Chips modelled (real pin numbers, active-low conventions):
  7400  Quad 2-input NAND
  7402  Quad 2-input NOR
  7404  Hex inverter
  7408  Quad 2-input AND
  7410  Triple 3-input NAND
  7411  Triple 3-input AND
  7420  Dual 4-input NAND
  7421  Dual 4-input AND
  7432  Quad 2-input OR
  7486  Quad 2-input XOR
  7476  Dual JK flip-flop (master-slave, active-low preset/clear)
  7483  4-bit binary full adder (inverted carry when used as subtractor)
  74153 Dual 4-to-1 multiplexer (active-low strobe)
  74139 Dual 2-to-4 decoder/demux (active-low enable, active-low outputs)
  7447  BCD-to-7-segment decoder/driver (active-low outputs, lights on 0)
  74147 10-to-4 priority encoder (active-low inputs, active-low outputs)
  74192 Synchronous 4-bit up/down BCD counter (active-high CLR, active-low LOAD)

Hardware rules enforced by every model:
  - powered=False means Vcc or GND is missing; the chip does nothing (empty outputs).
  - Floating TTL inputs read as logic 1 and add a warning string to the result.
  - Active-low signals are inverted at the model boundary so internal logic works
    with positive logic.
  - All output values in the state dict are JSON strings "0" or "1" so the Python
    and TypeScript engines produce identical JSON.

explanation_keys emitted:
  ics.unpowered         chip is not powered (Vcc or GND missing)
  ics.floating_input    at least one input is floating (treated as 1)
  ics.output            normal output produced
  ics.invalid_state     forbidden combination of inputs (e.g. both clears active)

error_category values from check_ics:
  wrong_output      one or more output pins differ from the truth table
  wrong_pin         answer references an unknown pin number
  invalid_format    answer cannot be parsed
"""

from grading import verdict as _verdict

_CHIP_IDS = (
    '7400', '7402', '7404', '7408', '7410', '7411', '7420', '7421',
    '7432', '7486', '7476', '7483', '74153', '74139', '7447', '74147', '74192',
)


def _float_warn(pin_name):
    return f'floating_input:{pin_name}'


def _get(pin_inputs, pin):
    """Return the value at pin (int or string key), or None if absent/floating."""
    v = pin_inputs.get(pin, pin_inputs.get(str(pin), None))
    if v is None:
        return None
    return int(v)


def _resolve(val, pin_name, warnings, float_as=1):
    """Return logic int value, treating None as `float_as` and recording a warning."""
    if val is None:
        warnings.append(_float_warn(pin_name))
        return float_as
    return int(val)


def _unpower():
    return {'outputs': {}, 'warnings': []}


# ---------------------------------------------------------------------------
# 7400 – Quad 2-input NAND (DIP-14)
# Pin map: 1A=1, 1B=2, 1Y=3, 2A=4, 2B=5, 2Y=6, GND=7
#          3Y=8, 3A=9, 3B=10, 4Y=11, 4A=12, 4B=13, Vcc=14
# Source: TI SN7400 datasheet
# ---------------------------------------------------------------------------
def _7400(pin_inputs, powered):
    if not powered:
        return _unpower()
    warnings = []
    gates = [(1, 2, 3), (4, 5, 6), (9, 10, 8), (12, 13, 11)]
    outputs = {}
    for a_pin, b_pin, y_pin in gates:
        a = _resolve(_get(pin_inputs, a_pin), str(a_pin), warnings)
        b = _resolve(_get(pin_inputs, b_pin), str(b_pin), warnings)
        outputs[str(y_pin)] = '0' if (a and b) else '1'
    return {'outputs': outputs, 'warnings': warnings}


# ---------------------------------------------------------------------------
# 7402 – Quad 2-input NOR (DIP-14)
# Pin map: 1Y=1, 1A=2, 1B=3, 2Y=4, 2A=5, 2B=6, GND=7
#          3A=8, 3B=9, 3Y=10, 4A=11, 4B=12, 4Y=13, Vcc=14
# Source: TI SN7402 datasheet
# ---------------------------------------------------------------------------
def _7402(pin_inputs, powered):
    if not powered:
        return _unpower()
    warnings = []
    gates = [(2, 3, 1), (5, 6, 4), (8, 9, 10), (11, 12, 13)]
    outputs = {}
    for a_pin, b_pin, y_pin in gates:
        a = _resolve(_get(pin_inputs, a_pin), str(a_pin), warnings)
        b = _resolve(_get(pin_inputs, b_pin), str(b_pin), warnings)
        outputs[str(y_pin)] = '0' if (a or b) else '1'
    return {'outputs': outputs, 'warnings': warnings}


# ---------------------------------------------------------------------------
# 7404 – Hex inverter (DIP-14)
# Pin map: 1A=1, 1Y=2, 2A=3, 2Y=4, 3A=5, 3Y=6, GND=7
#          4Y=8, 4A=9, 5Y=10, 5A=11, 6Y=12, 6A=13, Vcc=14
# Source: TI SN7404 datasheet
# ---------------------------------------------------------------------------
def _7404(pin_inputs, powered):
    if not powered:
        return _unpower()
    warnings = []
    gates = [(1, 2), (3, 4), (5, 6), (9, 8), (11, 10), (13, 12)]
    outputs = {}
    for a_pin, y_pin in gates:
        a = _resolve(_get(pin_inputs, a_pin), str(a_pin), warnings)
        outputs[str(y_pin)] = '0' if a else '1'
    return {'outputs': outputs, 'warnings': warnings}


# ---------------------------------------------------------------------------
# 7408 – Quad 2-input AND (DIP-14)
# Pin map: 1A=1, 1B=2, 1Y=3, 2A=4, 2B=5, 2Y=6, GND=7
#          3Y=8, 3A=9, 3B=10, 4Y=11, 4A=12, 4B=13, Vcc=14
# Source: TI SN7408 datasheet
# ---------------------------------------------------------------------------
def _7408(pin_inputs, powered):
    if not powered:
        return _unpower()
    warnings = []
    gates = [(1, 2, 3), (4, 5, 6), (9, 10, 8), (12, 13, 11)]
    outputs = {}
    for a_pin, b_pin, y_pin in gates:
        a = _resolve(_get(pin_inputs, a_pin), str(a_pin), warnings)
        b = _resolve(_get(pin_inputs, b_pin), str(b_pin), warnings)
        outputs[str(y_pin)] = '1' if (a and b) else '0'
    return {'outputs': outputs, 'warnings': warnings}


# ---------------------------------------------------------------------------
# 7410 – Triple 3-input NAND (DIP-14)
# Gate 1 inputs are non-consecutive: 1A=1, 1B=2, 1C=12, 1Y=13
# 2A=3, 2B=4, 2C=5, 2Y=6; 3A=9, 3B=10, 3C=11, 3Y=8
# Source: TI SN7410 datasheet
# ---------------------------------------------------------------------------
def _7410(pin_inputs, powered):
    if not powered:
        return _unpower()
    warnings = []
    gates = [(1, 2, 12, 13), (3, 4, 5, 6), (9, 10, 11, 8)]
    outputs = {}
    for a_pin, b_pin, c_pin, y_pin in gates:
        a = _resolve(_get(pin_inputs, a_pin), str(a_pin), warnings)
        b = _resolve(_get(pin_inputs, b_pin), str(b_pin), warnings)
        c = _resolve(_get(pin_inputs, c_pin), str(c_pin), warnings)
        outputs[str(y_pin)] = '0' if (a and b and c) else '1'
    return {'outputs': outputs, 'warnings': warnings}


# ---------------------------------------------------------------------------
# 7411 – Triple 3-input AND (DIP-14)
# Same pin layout as 7410 but AND function
# Source: TI SN7411 datasheet
# ---------------------------------------------------------------------------
def _7411(pin_inputs, powered):
    if not powered:
        return _unpower()
    warnings = []
    gates = [(1, 2, 12, 13), (3, 4, 5, 6), (9, 10, 11, 8)]
    outputs = {}
    for a_pin, b_pin, c_pin, y_pin in gates:
        a = _resolve(_get(pin_inputs, a_pin), str(a_pin), warnings)
        b = _resolve(_get(pin_inputs, b_pin), str(b_pin), warnings)
        c = _resolve(_get(pin_inputs, c_pin), str(c_pin), warnings)
        outputs[str(y_pin)] = '1' if (a and b and c) else '0'
    return {'outputs': outputs, 'warnings': warnings}


# ---------------------------------------------------------------------------
# 7420 – Dual 4-input NAND (DIP-14)
# 1A=1, 1B=2, NC=3, 1C=4, 1D=5, 1Y=6, GND=7
# 2Y=8, 2A=9, 2B=10, NC=11, 2C=12, 2D=13, Vcc=14
# Source: TI SN7420 datasheet
# ---------------------------------------------------------------------------
def _7420(pin_inputs, powered):
    if not powered:
        return _unpower()
    warnings = []
    gates = [(1, 2, 4, 5, 6), (9, 10, 12, 13, 8)]
    outputs = {}
    for a_pin, b_pin, c_pin, d_pin, y_pin in gates:
        a = _resolve(_get(pin_inputs, a_pin), str(a_pin), warnings)
        b = _resolve(_get(pin_inputs, b_pin), str(b_pin), warnings)
        c = _resolve(_get(pin_inputs, c_pin), str(c_pin), warnings)
        d = _resolve(_get(pin_inputs, d_pin), str(d_pin), warnings)
        outputs[str(y_pin)] = '0' if (a and b and c and d) else '1'
    return {'outputs': outputs, 'warnings': warnings}


# ---------------------------------------------------------------------------
# 7421 – Dual 4-input AND (DIP-14)
# Same pin layout as 7420 but AND function
# Source: TI SN7421 datasheet
# ---------------------------------------------------------------------------
def _7421(pin_inputs, powered):
    if not powered:
        return _unpower()
    warnings = []
    gates = [(1, 2, 4, 5, 6), (9, 10, 12, 13, 8)]
    outputs = {}
    for a_pin, b_pin, c_pin, d_pin, y_pin in gates:
        a = _resolve(_get(pin_inputs, a_pin), str(a_pin), warnings)
        b = _resolve(_get(pin_inputs, b_pin), str(b_pin), warnings)
        c = _resolve(_get(pin_inputs, c_pin), str(c_pin), warnings)
        d = _resolve(_get(pin_inputs, d_pin), str(d_pin), warnings)
        outputs[str(y_pin)] = '1' if (a and b and c and d) else '0'
    return {'outputs': outputs, 'warnings': warnings}


# ---------------------------------------------------------------------------
# 7432 – Quad 2-input OR (DIP-14)
# 1A=1, 1B=2, 1Y=3, 2A=4, 2B=5, 2Y=6, GND=7
# 3Y=8, 3A=9, 3B=10, 4Y=11, 4A=12, 4B=13, Vcc=14
# Source: TI SN7432 datasheet
# ---------------------------------------------------------------------------
def _7432(pin_inputs, powered):
    if not powered:
        return _unpower()
    warnings = []
    gates = [(1, 2, 3), (4, 5, 6), (9, 10, 8), (12, 13, 11)]
    outputs = {}
    for a_pin, b_pin, y_pin in gates:
        a = _resolve(_get(pin_inputs, a_pin), str(a_pin), warnings)
        b = _resolve(_get(pin_inputs, b_pin), str(b_pin), warnings)
        outputs[str(y_pin)] = '1' if (a or b) else '0'
    return {'outputs': outputs, 'warnings': warnings}


# ---------------------------------------------------------------------------
# 7486 – Quad 2-input XOR (DIP-14)
# 1A=1, 1B=2, 1Y=3, 2A=4, 2B=5, 2Y=6, GND=7
# 3Y=8, 3A=9, 3B=10, 4Y=11, 4A=12, 4B=13, Vcc=14
# Source: TI SN7486 datasheet
# ---------------------------------------------------------------------------
def _7486(pin_inputs, powered):
    if not powered:
        return _unpower()
    warnings = []
    gates = [(1, 2, 3), (4, 5, 6), (9, 10, 8), (12, 13, 11)]
    outputs = {}
    for a_pin, b_pin, y_pin in gates:
        a = _resolve(_get(pin_inputs, a_pin), str(a_pin), warnings)
        b = _resolve(_get(pin_inputs, b_pin), str(b_pin), warnings)
        outputs[str(y_pin)] = '1' if (a ^ b) else '0'
    return {'outputs': outputs, 'warnings': warnings}


# ---------------------------------------------------------------------------
# 7476 – Dual JK master-slave flip-flop (DIP-16)
# Active-low ~PRE and ~CLR; synchronous JK on CLK rising edge.
# ~1CLR=1, 1CLK=2, 1K=3, 1J=4, ~1PRE=5, 1Q=6, ~1Q=7, GND=8
# ~2CLR=9, 2CLK=10, 2K=11, 2J=12, ~2PRE=13, 2Q=14, ~2Q=15, Vcc=16
# Caller passes current Q via pseudo-keys '1Q_prev' and '2Q_prev' (not real pins).
# Source: TI SN7476 datasheet
# ---------------------------------------------------------------------------
def _7476(pin_inputs, powered):
    if not powered:
        return _unpower()
    warnings = []

    def _ff(clk_pin, j_pin, k_pin, pre_pin, clr_pin, q_prev_key):
        clk = _resolve(_get(pin_inputs, clk_pin), str(clk_pin), warnings)
        j   = _resolve(_get(pin_inputs, j_pin),   str(j_pin),   warnings)
        k   = _resolve(_get(pin_inputs, k_pin),   str(k_pin),   warnings)
        pre = _resolve(_get(pin_inputs, pre_pin), str(pre_pin), warnings)  # active-low
        clr = _resolve(_get(pin_inputs, clr_pin), str(clr_pin), warnings)  # active-low
        q_prev = _get(pin_inputs, q_prev_key)
        q = int(q_prev) if q_prev is not None else 0
        # Asynchronous overrides (active-low)
        if pre == 0 and clr == 0:
            return '1', '1'   # forbidden: both asserted → indeterminate, model as both 1
        if pre == 0:
            return '1', '0'
        if clr == 0:
            return '0', '1'
        # Synchronous JK on rising clock edge
        if clk:
            if j == 1 and k == 1:
                q = 1 - q       # toggle
            elif j == 1:
                q = 1
            elif k == 1:
                q = 0
        return str(q), str(1 - q)

    q1, qn1 = _ff(2, 4, 3, 5, 1, '1Q_prev')
    q2, qn2 = _ff(10, 12, 11, 13, 9, '2Q_prev')
    outputs = {'6': q1, '7': qn1, '14': q2, '15': qn2}
    return {'outputs': outputs, 'warnings': warnings}


# ---------------------------------------------------------------------------
# 7483 – 4-bit binary full adder (DIP-16)
# Standard SN7483A DIP-16 pin map:
#  B4=1, A4=2, S3=3, A3=4, B3=5, Vcc=6, B2=7, A2=8, GND=9 (note: on-chip Vcc/GND)
#  S2=10, B1=11, A1=12, S1=13, C0=14, C4=15, S4=16
# When used as subtractor: B inputs go through 7486 XOR with C0=1, giving
# 1's-complement + 1 = 2's complement. The carry-out C4 from the 7483 is then
# INVERTED relative to the borrow; this is the classic viva point.
# Source: TI SN7483A datasheet
# ---------------------------------------------------------------------------
def _7483(pin_inputs, powered):
    if not powered:
        return _unpower()
    warnings = []
    a1 = _resolve(_get(pin_inputs, 12), '12', warnings)
    a2 = _resolve(_get(pin_inputs, 8),  '8',  warnings)
    a3 = _resolve(_get(pin_inputs, 4),  '4',  warnings)
    a4 = _resolve(_get(pin_inputs, 2),  '2',  warnings)
    b1 = _resolve(_get(pin_inputs, 11), '11', warnings)
    b2 = _resolve(_get(pin_inputs, 7),  '7',  warnings)
    b3 = _resolve(_get(pin_inputs, 5),  '5',  warnings)
    b4 = _resolve(_get(pin_inputs, 1),  '1',  warnings)
    c0 = _resolve(_get(pin_inputs, 14), '14', warnings)

    a = a1 | (a2 << 1) | (a3 << 2) | (a4 << 3)
    b = b1 | (b2 << 1) | (b3 << 2) | (b4 << 3)
    total = a + b + c0
    s = total & 0xF
    c4 = (total >> 4) & 1
    outputs = {
        '13': str((s >> 0) & 1),   # S1
        '10': str((s >> 1) & 1),   # S2
        '3':  str((s >> 2) & 1),   # S3
        '16': str((s >> 3) & 1),   # S4
        '15': str(c4),             # C4
    }
    return {'outputs': outputs, 'warnings': warnings}


# ---------------------------------------------------------------------------
# 74153 – Dual 4-to-1 mux (DIP-16), active-low strobe
# ~1G=1, B=2, 1C3=3, 1C2=4, 1C1=5, 1C0=6, 1Y=7, GND=8
# 2Y=9, 2C0=10, 2C1=11, 2C2=12, 2C3=13, A=14, ~2G=15, Vcc=16
# Select = 2*B + A; enabled when ~G=0.
# Source: TI SN74153 datasheet
# ---------------------------------------------------------------------------
def _74153(pin_inputs, powered):
    if not powered:
        return _unpower()
    warnings = []
    a   = _resolve(_get(pin_inputs, 14), '14', warnings)
    b   = _resolve(_get(pin_inputs, 2),  '2',  warnings)
    sel = (b << 1) | a   # 0..3

    # Mux 1
    g1  = _resolve(_get(pin_inputs, 1),  '1',  warnings)   # active-low strobe
    c10 = _resolve(_get(pin_inputs, 6),  '6',  warnings)
    c11 = _resolve(_get(pin_inputs, 5),  '5',  warnings)
    c12 = _resolve(_get(pin_inputs, 4),  '4',  warnings)
    c13 = _resolve(_get(pin_inputs, 3),  '3',  warnings)
    y1 = '0' if g1 else str([c10, c11, c12, c13][sel])

    # Mux 2
    g2  = _resolve(_get(pin_inputs, 15), '15', warnings)   # active-low strobe
    c20 = _resolve(_get(pin_inputs, 10), '10', warnings)
    c21 = _resolve(_get(pin_inputs, 11), '11', warnings)
    c22 = _resolve(_get(pin_inputs, 12), '12', warnings)
    c23 = _resolve(_get(pin_inputs, 13), '13', warnings)
    y2 = '0' if g2 else str([c20, c21, c22, c23][sel])

    return {'outputs': {'7': y1, '9': y2}, 'warnings': warnings}


# ---------------------------------------------------------------------------
# 74139 – Dual 2-to-4 decoder (DIP-16), active-low enable and outputs
# ~1G=1, 1A=2, 1B=3, ~1Y0=4, ~1Y1=5, ~1Y2=6, ~1Y3=7, GND=8
# ~2Y3=9, ~2Y2=10, ~2Y1=11, ~2Y0=12, 2B=13, 2A=14, ~2G=15, Vcc=16
# When enabled (~G=0): ~Yi = 0 for the selected i; others = 1.
# Source: TI SN74139 datasheet
# ---------------------------------------------------------------------------
def _74139(pin_inputs, powered):
    if not powered:
        return _unpower()
    warnings = []

    def _decode(g_pin, a_pin, b_pin, y_pins):
        g   = _resolve(_get(pin_inputs, g_pin), str(g_pin), warnings)
        a   = _resolve(_get(pin_inputs, a_pin), str(a_pin), warnings)
        bv  = _resolve(_get(pin_inputs, b_pin), str(b_pin), warnings)
        sel = (bv << 1) | a
        return {str(yp): ('1' if (g or i != sel) else '0')
                for i, yp in enumerate(y_pins)}

    outputs = {}
    outputs.update(_decode(1,  2,  3,  [4,  5,  6,  7]))
    outputs.update(_decode(15, 14, 13, [12, 11, 10, 9]))
    return {'outputs': outputs, 'warnings': warnings}


# ---------------------------------------------------------------------------
# 7447 – BCD-to-7-segment decoder/driver (DIP-16)
# Active-low outputs: a segment is ON (lit) when the output is 0.
# B=1, C=2, ~LT=3, ~BI/~RBO=4, ~RBI=5, D=6, A=7, GND=8
# ~a=9, ~b=10, ~c=11, ~d=12, ~e=13, ~f=14, ~g=15, Vcc=16
# Inputs: A(LSB)=7, B=1, C=2, D(MSB)=6
# Source: TI SN7447A datasheet
# ---------------------------------------------------------------------------
_7447_SEGMENTS = [
    # a  b  c  d  e  f  g  (1 = lit, 0 = off)
    (1, 1, 1, 1, 1, 1, 0),   # 0
    (0, 1, 1, 0, 0, 0, 0),   # 1
    (1, 1, 0, 1, 1, 0, 1),   # 2
    (1, 1, 1, 1, 0, 0, 1),   # 3
    (0, 1, 1, 0, 0, 1, 1),   # 4
    (1, 0, 1, 1, 0, 1, 1),   # 5
    (0, 0, 1, 1, 1, 1, 1),   # 6
    (1, 1, 1, 0, 0, 0, 0),   # 7
    (1, 1, 1, 1, 1, 1, 1),   # 8
    (1, 1, 1, 0, 0, 1, 1),   # 9
    (0, 0, 0, 1, 1, 0, 1),   # 10
    (0, 0, 1, 1, 0, 0, 1),   # 11
    (0, 1, 0, 0, 0, 1, 1),   # 12
    (1, 0, 0, 1, 0, 1, 1),   # 13
    (0, 0, 0, 1, 1, 1, 1),   # 14
    (0, 0, 0, 0, 0, 0, 0),   # 15 (all off)
]
_SEG_PINS = [9, 10, 11, 12, 13, 14, 15]  # ~a..~g


def _7447(pin_inputs, powered):
    if not powered:
        return _unpower()
    warnings = []
    a_in = _resolve(_get(pin_inputs, 7), '7', warnings)   # A (LSB)
    b_in = _resolve(_get(pin_inputs, 1), '1', warnings)   # B
    c_in = _resolve(_get(pin_inputs, 2), '2', warnings)   # C
    d_in = _resolve(_get(pin_inputs, 6), '6', warnings)   # D (MSB)
    lt   = _resolve(_get(pin_inputs, 3), '3', warnings)   # ~LT active-low
    bi   = _resolve(_get(pin_inputs, 4), '4', warnings)   # ~BI active-low

    if bi == 0:
        # Blanking: all segments off (outputs high)
        return {'outputs': {str(p): '1' for p in _SEG_PINS}, 'warnings': warnings}
    if lt == 0:
        # Lamp test: all segments on (outputs low)
        return {'outputs': {str(p): '0' for p in _SEG_PINS}, 'warnings': warnings}

    bcd  = a_in | (b_in << 1) | (c_in << 2) | (d_in << 3)
    segs = _7447_SEGMENTS[bcd]
    outputs = {str(_SEG_PINS[i]): ('0' if segs[i] else '1') for i in range(7)}
    return {'outputs': outputs, 'warnings': warnings}


# ---------------------------------------------------------------------------
# 74147 – 10-to-4 priority encoder (DIP-16)
# Active-low inputs (~I1–~I9) and active-low outputs (~A, ~B, ~C, ~D)
# ~I4=1, ~I5=2, ~I6=3, ~I7=4, ~I8=5, ~I9=6, ~D=7, ~C=8, GND=9
# ~B=10, ~A=11, ~I1=12, ~I2=13, ~I3=14, NC=15, Vcc=16
# Priority: highest active (~input=0) digit wins; no explicit I0 input.
# Source: TI SN74147 datasheet
# ---------------------------------------------------------------------------
def _74147(pin_inputs, powered):
    if not powered:
        return _unpower()
    warnings = []
    # (pin, digit) sorted by pin number for reproducible warnings
    pin_digit = [(1, 4), (2, 5), (3, 6), (4, 7), (5, 8), (6, 9),
                 (12, 1), (13, 2), (14, 3)]
    active = []
    for pin, digit in pin_digit:
        val = _resolve(_get(pin_inputs, pin), str(pin), warnings)
        if val == 0:   # active-low: asserted when 0
            active.append(digit)
    code = max(active) if active else 0
    a = (code >> 0) & 1
    b = (code >> 1) & 1
    c = (code >> 2) & 1
    d = (code >> 3) & 1
    outputs = {
        '11': str(1 - a),   # ~A
        '10': str(1 - b),   # ~B
        '8':  str(1 - c),   # ~C
        '7':  str(1 - d),   # ~D
    }
    return {'outputs': outputs, 'warnings': warnings}


# ---------------------------------------------------------------------------
# 74192 – Synchronous 4-bit up/down BCD counter (DIP-16)
# B=1, QB=2, QA=3, ~CD=4, ~CU=5, QD=6, QC=7, GND=8
# D=9, C=10, ~LOAD=11, ~BORROW=12, ~CARRY=13, CLR=14, A=15, Vcc=16
# CLR is active-HIGH. ~LOAD is active-low. ~CU and ~CD are clock inputs
# (count occurs on rising edge of the respective clock, with the other held high).
# ~CARRY goes low during the clock that wraps count from 9→0 (up count).
# ~BORROW goes low during the clock that wraps count from 0→9 (down count).
# Source: TI SN74192 datasheet
# ---------------------------------------------------------------------------
def _74192(pin_inputs, powered):
    if not powered:
        return _unpower()
    warnings = []
    qa   = _resolve(_get(pin_inputs, 15), '15', warnings)   # A (LSB, data/count input)
    qb   = _resolve(_get(pin_inputs, 1),  '1',  warnings)   # B
    qc   = _resolve(_get(pin_inputs, 10), '10', warnings)   # C
    qd   = _resolve(_get(pin_inputs, 9),  '9',  warnings)   # D (MSB)
    q_in = (qd << 3) | (qc << 2) | (qb << 1) | qa
    if q_in > 9:
        q_in = q_in % 10

    clr  = _resolve(_get(pin_inputs, 14), '14', warnings)   # CLR active-high
    load = _resolve(_get(pin_inputs, 11), '11', warnings)   # ~LOAD active-low
    cu   = _resolve(_get(pin_inputs, 5),  '5',  warnings)   # ~CU: 0 triggers up-count
    cd   = _resolve(_get(pin_inputs, 4),  '4',  warnings)   # ~CD: 0 triggers down-count

    if clr:
        q = 0
    elif load == 0:
        q = q_in
    elif cu == 0 and cd == 1:
        q = (q_in + 1) % 10
    elif cu == 1 and cd == 0:
        q = (q_in - 1) % 10
    else:
        q = q_in   # hold

    carry  = 1 if (cu == 0 and cd == 1 and q_in == 9 and q == 0) else 0
    borrow = 1 if (cu == 1 and cd == 0 and q_in == 0 and q == 9) else 0

    outputs = {
        '3':  str((q >> 0) & 1),    # QA
        '2':  str((q >> 1) & 1),    # QB
        '7':  str((q >> 2) & 1),    # QC
        '6':  str((q >> 3) & 1),    # QD
        '13': str(0 if carry else 1),    # ~CARRY (active-low)
        '12': str(0 if borrow else 1),   # ~BORROW (active-low)
    }
    return {'outputs': outputs, 'warnings': warnings}


# ---------------------------------------------------------------------------
# Dispatch table
# ---------------------------------------------------------------------------
_MODELS = {
    '7400': _7400, '7402': _7402, '7404': _7404, '7408': _7408,
    '7410': _7410, '7411': _7411, '7420': _7420, '7421': _7421,
    '7432': _7432, '7486': _7486, '7476': _7476, '7483': _7483,
    '74153': _74153, '74139': _74139, '7447': _7447, '74147': _74147,
    '74192': _74192,
}


# ---------------------------------------------------------------------------
# Public API
# ---------------------------------------------------------------------------

def ics_trace(chip_id: str, pin_inputs: dict, powered: bool = True) -> dict:
    """Simulate one combinational evaluation (or one clock event for sequential chips).

    Parameters
    ----------
    chip_id    : e.g. '7400', '7483', '74192'
    pin_inputs : dict mapping pin number (int or str) to 0, 1, or None (floating)
    powered    : True when both Vcc and GND are connected

    Returns a step trace with two steps:
      Step 0 – inputs loaded (starting state)
      Step 1 – outputs computed

    All output values in the state dict are strings "0" or "1" so the JSON
    produced by Python and TypeScript is identical.
    """
    if chip_id not in _CHIP_IDS:
        raise ValueError(
            f'Unknown chip id {chip_id!r}. Supported: {", ".join(_CHIP_IDS)}'
        )
    if not isinstance(pin_inputs, dict):
        raise ValueError('pin_inputs must be a dict of pin→value')
    for v in pin_inputs.values():
        if v not in (0, 1, None):
            raise ValueError('pin values must be 0, 1 or None (floating)')

    result  = _MODELS[chip_id](pin_inputs, powered)
    outputs  = result['outputs']     # dict of str(pin) → '0'|'1'
    warnings = result['warnings']    # list of warning strings

    # Normalise inputs for JSON: keys are strings, values are strings
    norm_inputs = {str(k): (str(v) if v is not None else 'float')
                   for k, v in pin_inputs.items()}

    state = {
        'chip':     chip_id,
        'powered':  powered,
        'inputs':   norm_inputs,
        'outputs':  dict(outputs),
        'warnings': list(warnings),
    }

    key0 = 'ics.unpowered' if not powered else 'ics.output'
    key1 = 'ics.unpowered' if not powered else (
        'ics.floating_input' if warnings else 'ics.output'
    )

    return {
        'version': 1,
        'domain':  'ics',
        'steps': [
            {
                'index':          0,
                'label':          f'{chip_id}: inputs loaded',
                'state':          dict(state),
                'changed':        [],
                'explanation_key': key0,
            },
            {
                'index':          1,
                'label':          f'{chip_id}: outputs computed',
                'state':          dict(state),
                'changed':        ['outputs'],
                'explanation_key': key1,
            },
        ],
    }


def check_ics(spec: dict, answer) -> dict:
    """Check a student's output prediction against real chip behaviour.

    spec keys:
      chip_id    : chip identifier string
      pin_inputs : {pin→value} dict (string or int keys, int values)
      powered    : bool (default True)
    answer:
      dict of {pin_number_str → 0|1} for the output pins to check

    Returns a verdict dict.
    """
    if not isinstance(answer, dict):
        return _verdict(False, 0, None, 'invalid_format')

    try:
        chip_id   = str(spec['chip_id'])
        raw_pins  = spec['pin_inputs']
        pin_inputs = {int(k): v for k, v in raw_pins.items()}
        powered   = bool(spec.get('powered', True))
    except (KeyError, TypeError, ValueError):
        return _verdict(False, 0, None, 'invalid_format')

    try:
        trace = ics_trace(chip_id, pin_inputs, powered)
    except ValueError:
        return _verdict(False, 0, None, 'invalid_format')

    expected = trace['steps'][1]['state']['outputs']

    for i, (pin_str, given_val) in enumerate(sorted(answer.items())):
        if pin_str not in expected:
            return _verdict(False, 0, None, 'wrong_pin')
        if str(given_val) not in ('0', '1'):
            return _verdict(False, 0, None, 'invalid_format')
        if str(given_val) != expected[pin_str]:
            return _verdict(False, 0.0, i, 'wrong_output')

    return _verdict(True, 1.0, None, None)
