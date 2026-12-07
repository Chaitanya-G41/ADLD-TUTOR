"""Domain: multiply. Unsigned shift-and-add, signed Booth (radix 2) and bit-pair (radix 4) recoding.

Signed multiplication follows Hamacher: Booth's algorithm handles two's complement operands,
and bit-pair recoding is the fast version that halves the number of additions.

explanation_keys emitted:
  multiply.start               registers loaded
  multiply.unsigned.add        multiplier bit is 1, so add the multiplicand
  multiply.unsigned.skip       multiplier bit is 0, nothing to add
  multiply.shift               shift the registers right by one place
  multiply.booth.add           pair 01: add the multiplicand
  multiply.booth.subtract      pair 10: subtract the multiplicand
  multiply.booth.skip          pair 00 or 11: no add or subtract
  multiply.bitpair.recode      multiplier recoded into radix-4 digits from -2 to +2
  multiply.bitpair.partial     one partial product, digit times multiplicand, shifted left
  multiply.product             final product

error_category values from check_multiply: sign_error, shift_error, wrong_product, invalid_format
"""
import re

from grading import verdict

METHODS = ('unsigned', 'booth', 'bitpair')
# (multiplier bit i+1, bit i, bit i-1) -> digit
BITPAIR_DIGIT = {'000': 0, '001': 1, '010': 1, '011': 2, '100': -2, '101': -1, '110': -1, '111': 0}


def _bits(value, width):
    return format(value & ((1 << width) - 1), f'0{width}b')


def _signed(bits):
    value = int(bits, 2)
    return value - (1 << len(bits)) if bits[0] == '1' else value


def _validate(multiplicand, multiplier, method, width):
    if method not in METHODS:
        raise ValueError(f"method must be one of {', '.join(METHODS)}")
    if not isinstance(width, int) or isinstance(width, bool) or not 2 <= width <= 8:
        raise ValueError('Width must be 2 to 8')
    if method == 'bitpair' and width % 2:
        raise ValueError('Bit-pair recoding needs an even width')
    low, high = (0, (1 << width) - 1) if method == 'unsigned' else (-(1 << (width - 1)), (1 << (width - 1)) - 1)
    for name, value in (('multiplicand', multiplicand), ('multiplier', multiplier)):
        if not isinstance(value, int) or isinstance(value, bool) or not low <= value <= high:
            raise ValueError(f'{name} must be an integer from {low} to {high} for {method} with {width} bits')


def _to_int(value):
    """Integers, integer-valued numbers and plain integer text are accepted; anything else is invalid."""
    if isinstance(value, bool):
        raise ValueError('not an integer')
    if isinstance(value, int):
        return value
    if isinstance(value, float) and value.is_integer():
        return int(value)
    if isinstance(value, str) and re.fullmatch(r'[+-]?[0-9]+', value.strip()):
        return int(value.strip())
    raise ValueError('not an integer')


def multiply_trace(multiplicand: int, multiplier: int, method: str = 'booth', width: int = 4):
    _validate(multiplicand, multiplier, method, width)
    build = {'unsigned': _unsigned, 'booth': _booth, 'bitpair': _bitpair}[method]
    return {'version': 1, 'domain': 'multiply', 'steps': build(multiplicand, multiplier, width)}


class _Steps:
    def __init__(self, state):
        self.state, self.steps = state, []

    def add(self, label, key, changed, note=None):
        step = dict(index=len(self.steps), label=label, state=dict(self.state), changed=list(changed), explanation_key=key)
        if note:
            step['note'] = note
        self.steps.append(step)


def _unsigned(multiplicand, multiplier, n):
    m_bits = _bits(multiplicand, n)
    s = _Steps(dict(M=m_bits, C='0', A='0' * n, Q=_bits(multiplier, n), cycle=0, product=None))
    s.add(f'Load M = {multiplicand} and Q = {multiplier}; clear C and A', 'multiply.start', [])
    for cycle in range(1, n + 1):
        s.state['cycle'] = cycle
        if s.state['Q'][-1] == '1':
            total = int(s.state['A'], 2) + multiplicand
            s.state['C'], s.state['A'] = str(total >> n), _bits(total, n)
            s.add(f'Cycle {cycle}: Q0 is 1, so add M to A', 'multiply.unsigned.add', ['C', 'A', 'cycle'])
        else:
            s.add(f'Cycle {cycle}: Q0 is 0, so no add', 'multiply.unsigned.skip', ['cycle'])
        whole = s.state['C'] + s.state['A'] + s.state['Q']
        shifted = '0' + whole[:-1]
        s.state['C'], s.state['A'], s.state['Q'] = shifted[0], shifted[1:n + 1], shifted[n + 1:]
        s.add(f'Cycle {cycle}: shift C, A, Q right', 'multiply.shift', ['C', 'A', 'Q'])
    s.state['product'] = int(s.state['A'] + s.state['Q'], 2)
    s.add(f'Product = A:Q = {s.state["product"]}', 'multiply.product', ['product'])
    return s.steps


def _booth(multiplicand, multiplier, n):
    s = _Steps(dict(M=_bits(multiplicand, n), A='0' * n, Q=_bits(multiplier, n), Q_1='0', cycle=0, product=None))
    s.add(f'Load M = {multiplicand} and Q = {multiplier}; clear A and Q-1', 'multiply.start', [])
    for cycle in range(1, n + 1):
        s.state['cycle'] = cycle
        pair = s.state['Q'][-1] + s.state['Q_1']
        a_value = _signed(s.state['A'])
        if pair == '01':
            extended, key, what = a_value + multiplicand, 'multiply.booth.add', 'add M to A'
        elif pair == '10':
            extended, key, what = a_value - multiplicand, 'multiply.booth.subtract', 'subtract M from A'
        else:
            extended, key, what = a_value, 'multiply.booth.skip', 'no add or subtract'
        ext = _bits(extended, n + 1)
        if pair in ('01', '10'):
            s.state['A'] = ext
            s.add(f'Cycle {cycle}: Q0 Q-1 = {pair}, {what}', key, ['A', 'cycle'],
                  'A is shown with one extra sign bit here so the result cannot overflow.')
        else:
            s.add(f'Cycle {cycle}: Q0 Q-1 = {pair}, {what}', key, ['cycle'])
            ext = s.state['A'][0] + s.state['A']
        q = s.state['Q']
        s.state['A'], s.state['Q'], s.state['Q_1'] = ext[:n], ext[n] + q[:-1], q[-1]
        s.add(f'Cycle {cycle}: arithmetic shift right A, Q, Q-1', 'multiply.shift', ['A', 'Q', 'Q_1'])
    s.state['product'] = _signed(s.state['A'] + s.state['Q'])
    s.add(f'Product = A:Q = {s.state["product"]}', 'multiply.product', ['product'])
    return s.steps


def _bitpair(multiplicand, multiplier, n):
    q_bits = _bits(multiplier, n)
    s = _Steps(dict(M=_bits(multiplicand, n), Q=q_bits, recoded=None, partial=None, P='0' * (2 * n), product=None))
    s.add(f'Load M = {multiplicand} and Q = {multiplier}; clear the running total', 'multiply.start', [])
    digits = []
    for pair in range(n // 2):
        lsb = 2 * pair  # multiplier bit numbers: lsb + 1, lsb, lsb - 1 (bit -1 is 0)
        high, mid = q_bits[n - 1 - (lsb + 1)], q_bits[n - 1 - lsb]
        low = q_bits[n - lsb] if lsb > 0 else '0'
        digits.append(BITPAIR_DIGIT[high + mid + low])
    s.state['recoded'] = digits
    s.add('Recode the multiplier into radix-4 digits, least significant pair first', 'multiply.bitpair.recode', ['recoded'])
    total = 0
    for pair, digit in enumerate(digits):
        partial = digit * multiplicand * (4 ** pair)
        total += partial
        s.state['partial'] = _bits(partial, 2 * n)
        s.state['P'] = _bits(total, 2 * n)
        s.add(f'Pair {pair}: digit {digit:+d} \u00d7 M, shifted left {2 * pair}', 'multiply.bitpair.partial', ['partial', 'P'])
    s.state['product'] = _signed(s.state['P'])
    s.add(f'Product = {s.state["product"]}', 'multiply.product', ['product'])
    return s.steps


def check_multiply(spec, answer):
    """spec: {method, multiplicand, multiplier, width}; answer: the product as an integer or integer text."""
    expected = multiply_trace(spec['multiplicand'], spec['multiplier'], spec['method'], spec['width'])['steps'][-1]['state']['product']
    try:
        given = _to_int(answer)
    except ValueError:
        return verdict(False, 0, None, 'invalid_format')
    if given == expected:
        return verdict(True, 1.0, None, None)
    if expected != 0 and given == -expected:
        return verdict(False, 0.0, None, 'sign_error')
    if expected != 0 and (given in (expected * 2, expected * 4) or (expected % 2 == 0 and given == expected // 2)):
        return verdict(False, 0.0, None, 'shift_error')
    return verdict(False, 0.0, None, 'wrong_product')
