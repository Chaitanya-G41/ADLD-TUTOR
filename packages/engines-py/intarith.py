"""Domain: intarith. Radix conversion and signed (two's complement) add and subtract.

explanation_keys emitted:
  intarith.operands        starting values in binary
  intarith.invert          subtraction: complement every bit of B
  intarith.carry_in        subtraction: carry-in of 1 completes the two's complement
  intarith.add_bit         one full-adder column, least significant bit first
  intarith.overflow        overflow = carry into the sign bit differs from carry out of it
  intarith.read_digits     radix: value read in its own base
  intarith.divide          radix: divide by the target base, keep the remainder
  intarith.result          radix: remainders read from last to first

error_category values from check_intarith:
  wrong_bits, overflow_missed, overflow_false_alarm, wrong_digits, digits_reversed, invalid_format
"""
import re

from grading import verdict

DIGITS = '0123456789ABCDEF'
MAX_EXACT = 2 ** 53 - 1  # keep every integer exactly representable in JSON and JavaScript


def to_bits(value, width):
    return format(value & ((1 << width) - 1), f'0{width}b')


def from_bits(bits):
    value = int(bits, 2)
    return value - (1 << len(bits)) if bits[0] == '1' else value


def signed_add(a: int, b: int, width: int = 4):
    """Kept for existing imports: signed addition with an overflow flag."""
    if not 2 <= width <= 32:
        raise ValueError('Width must be 2\u201332')
    limit = 1 << (width - 1)
    if not -limit <= a < limit or not -limit <= b < limit:
        raise ValueError('Operand outside signed range')
    raw = a + b
    return {'bits': format(raw & ((1 << width) - 1), f'0{width}b'), 'overflow': not -limit <= raw < limit}


def _check_signed_inputs(a, b, op, width):
    if op not in ('add', 'sub'):
        raise ValueError("op must be 'add' or 'sub'")
    if not isinstance(width, int) or not 2 <= width <= 16:
        raise ValueError('Width must be 2 to 16')
    limit = 1 << (width - 1)
    for name, value in (('a', a), ('b', b)):
        if not isinstance(value, int) or isinstance(value, bool) or not -limit <= value < limit:
            raise ValueError(f'{name} must be an integer from {-limit} to {limit - 1} for {width} bits')


def signed_arith_trace(a: int, b: int, op: str = 'add', width: int = 4):
    """Column-by-column two's complement addition or subtraction with an overflow flag."""
    _check_signed_inputs(a, b, op, width)
    a_bits, b_bits = to_bits(a, width), to_bits(b, width)
    state = dict(A=a_bits, B=b_bits, carry_in=0, carries='_' * width, sum='_' * width,
                 carry_out=None, overflow=None, result=None)
    steps = []

    def add_step(label, key, changed, note=None):
        step = dict(index=len(steps), label=label, state=dict(state), changed=list(changed), explanation_key=key)
        if note:
            step['note'] = note
        steps.append(step)

    verb = 'A + B' if op == 'add' else 'A \u2212 B'
    add_step(f'Write {verb} in {width}-bit two\u2019s complement', 'intarith.operands', [])
    carry = 0
    if op == 'sub':
        state['B'] = ''.join('1' if c == '0' else '0' for c in b_bits)
        add_step('Complement every bit of B', 'intarith.invert', ['B'])
        carry = 1
        state['carry_in'] = 1
        carries = list(state['carries'])
        carries[width - 1] = '1'
        state['carries'] = ''.join(carries)
        add_step('Carry-in of 1 completes the two\u2019s complement', 'intarith.carry_in', ['carry_in', 'carries'])
    else:
        carries = list(state['carries'])
        carries[width - 1] = '0'
        state['carries'] = ''.join(carries)
    sums = list(state['sum'])
    into_msb = 0
    for i in range(width):
        pos = width - 1 - i
        x, y = int(state['A'][pos]), int(state['B'][pos])
        total = x + y + carry
        sums[pos] = str(total & 1)
        carry = total >> 1
        if i == width - 1:
            into_msb = int(carries[pos])
            state['carry_out'] = carry
        else:
            carries[pos - 1] = str(carry)
        state['sum'] = ''.join(sums)
        state['carries'] = ''.join(carries)
        changed = ['sum', 'carries'] if i < width - 1 else ['sum', 'carry_out']
        add_step(f'Add bit {i}: {x} + {y} + {int(carries[pos])} gives {sums[pos]}, carry {carry}', 'intarith.add_bit', changed)
    state['overflow'] = into_msb != state['carry_out']
    state['result'] = from_bits(state['sum'])
    note = 'For subtraction, a carry out of 1 means no borrow.' if op == 'sub' else None
    add_step('Overflow if the carry into the sign bit differs from the carry out of it', 'intarith.overflow',
             ['overflow', 'result'], note)
    return {'version': 1, 'domain': 'intarith', 'steps': steps}


def _parse_digits(text, base):
    cleaned = str(text).strip().upper()
    if not cleaned or not re.fullmatch(r'[0-9A-F]+', cleaned) or any(DIGITS.index(c) >= base for c in cleaned):
        raise ValueError(f'"{text}" is not a valid base-{base} number')
    return cleaned


def radix_trace(value: str, from_base: int, to_base: int):
    """Convert a non-negative integer between bases 2 to 16 by repeated division."""
    for name, base in (('from_base', from_base), ('to_base', to_base)):
        if not isinstance(base, int) or isinstance(base, bool) or not 2 <= base <= 16:
            raise ValueError(f'{name} must be an integer from 2 to 16')
    digits = _parse_digits(value, from_base)
    if len(digits) > 40:
        raise ValueError('Value is too long (40 digits at most)')
    number = int(digits, from_base)
    if number > MAX_EXACT:
        raise ValueError('Value is too large (at most 2^53 - 1)')
    state = dict(decimal=number, quotient=number, remainder=None, digits='', result=None)
    steps = []

    def add_step(label, key, changed):
        steps.append(dict(index=len(steps), label=label, state=dict(state), changed=list(changed), explanation_key=key))

    add_step(f'{digits} in base {from_base} is {number} in decimal', 'intarith.read_digits', [])
    quotient, collected = number, ''
    while True:
        quotient, remainder = divmod(quotient, to_base)
        collected = DIGITS[remainder] + collected
        state['quotient'], state['remainder'], state['digits'] = quotient, DIGITS[remainder], collected
        add_step(f'Divide by {to_base}: quotient {quotient}, remainder {DIGITS[remainder]}', 'intarith.divide',
                 ['quotient', 'remainder', 'digits'])
        if quotient == 0:
            break
    state['result'] = collected
    add_step(f'Read the remainders from last to first: {collected}', 'intarith.result', ['result'])
    return {'version': 1, 'domain': 'intarith', 'steps': steps}


def check_intarith(spec, answer):
    """spec: {kind:'signed_arith', a, b, op, width} with answer {bits, overflow};
    or {kind:'radix', value, from_base, to_base} with answer text."""
    kind = spec.get('kind')
    if kind == 'signed_arith':
        return _check_signed(spec, answer)
    if kind == 'radix':
        return _check_radix(spec, answer)
    raise ValueError("spec.kind must be 'signed_arith' or 'radix'")


def _check_signed(spec, answer):
    width = spec['width']
    final = signed_arith_trace(spec['a'], spec['b'], spec['op'], width)['steps'][-1]['state']
    try:
        bits = re.sub(r'\s+', '', str(answer['bits']))
        flag = answer['overflow']
        if not re.fullmatch(f'[01]{{{width}}}', bits) or not isinstance(flag, bool):
            raise ValueError
    except (KeyError, TypeError, ValueError):
        return verdict(False, 0, None, 'invalid_format')
    bits_ok, flag_ok = bits == final['sum'], flag == final['overflow']
    if bits_ok and flag_ok:
        return verdict(True, 1.0, None, None)
    wrong = next((i for i in range(width) if bits[i] != final['sum'][i]), None)
    matching = sum(1 for i in range(width) if bits[i] == final['sum'][i]) / width
    partial = 0.5 * matching + (0.5 if flag_ok else 0)
    if not bits_ok:
        return verdict(False, partial, wrong, 'wrong_bits')
    return verdict(False, partial, None, 'overflow_missed' if final['overflow'] else 'overflow_false_alarm')


def _check_radix(spec, answer):
    expected = radix_trace(spec['value'], spec['from_base'], spec['to_base'])['steps'][-1]['state']['result']
    try:
        given = _parse_digits(answer, spec['to_base']).lstrip('0') or '0'
    except ValueError:
        return verdict(False, 0, None, 'invalid_format')
    if given == expected:
        return verdict(True, 1.0, None, None)
    wrong = next((i for i in range(min(len(given), len(expected))) if given[i] != expected[i]), min(len(given), len(expected)))
    if given == expected[::-1]:
        return verdict(False, 0.5, wrong, 'digits_reversed')
    return verdict(False, 0.0, wrong, 'wrong_digits')
