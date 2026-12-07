"""Domain: divide. Unsigned integer division, restoring and non-restoring.

Registers: A holds the partial remainder in two's complement so it can go negative, Q holds the dividend
and fills with quotient bits, M holds the divisor. In Q a '_' marks the bit still to be decided.
A is n+1 bits wide for restoring division. Non-restoring division can step below -M and double it
on the next shift, so A gets one more bit (n+2) to stay correct for every divisor.

explanation_keys emitted:
  divide.start                  registers loaded
  divide.shift                  shift A and Q left by one place
  divide.subtract               A = A - M
  divide.add                    non-restoring only: A = A + M when A was negative
  divide.restore                restoring only: the subtraction went negative, so add M back
  divide.quotient_bit           the new quotient bit
  divide.final_restore          non-restoring only: correct a negative final remainder
  divide.result                 quotient and remainder

error_category values from check_divide: quotient_wrong, remainder_wrong, both_wrong, invalid_format
"""
import re

from grading import verdict

METHODS = ('restoring', 'nonrestoring')


def _bits(value, width):
    return format(value & ((1 << width) - 1), f'0{width}b')


def _signed(bits):
    value = int(bits, 2)
    return value - (1 << len(bits)) if bits[0] == '1' else value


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


def divide_trace(dividend: int, divisor: int, method: str = 'restoring', width: int = 4):
    if method not in METHODS:
        raise ValueError(f"method must be one of {', '.join(METHODS)}")
    if not isinstance(width, int) or isinstance(width, bool) or not 2 <= width <= 8:
        raise ValueError('Width must be 2 to 8')
    top = (1 << width) - 1
    for name, value in (('dividend', dividend), ('divisor', divisor)):
        if not isinstance(value, int) or isinstance(value, bool) or not 0 <= value <= top:
            raise ValueError(f'{name} must be an integer from 0 to {top} for {width} bits')
    if divisor == 0:
        raise ValueError('Divisor cannot be zero')
    n = width
    a_width = n + 1 if method == 'restoring' else n + 2
    state = dict(M=_bits(divisor, n), A='0' * a_width, Q=_bits(dividend, n), cycle=0, quotient=None, remainder=None)
    steps = []

    def add(label, key, changed, note=None):
        step = dict(index=len(steps), label=label, state=dict(state), changed=list(changed), explanation_key=key)
        if note:
            step['note'] = note
        steps.append(step)

    add(f'Load Q = {dividend} (dividend) and M = {divisor} (divisor); clear A', 'divide.start', [],
        None if method == 'restoring' else 'A has one extra bit of headroom because the partial remainder can go below -M.')
    for cycle in range(1, n + 1):
        state['cycle'] = cycle
        was_negative = state['A'][0] == '1'
        a_value = _signed(state['A'])
        shifted = _bits((a_value << 1) | int(state['Q'][0]), a_width)
        state['A'], state['Q'] = shifted, state['Q'][1:] + '_'
        add(f'Cycle {cycle}: shift A and Q left', 'divide.shift', ['A', 'Q', 'cycle'])
        if method == 'nonrestoring' and was_negative:
            a_after = _signed(state['A']) + divisor
            state['A'] = _bits(a_after, a_width)
            add(f'Cycle {cycle}: A was negative, so add M', 'divide.add', ['A'])
        else:
            a_after = _signed(state['A']) - divisor
            state['A'] = _bits(a_after, a_width)
            add(f'Cycle {cycle}: subtract M from A', 'divide.subtract', ['A'])
        if method == 'restoring':
            if a_after < 0:
                state['A'] = _bits(a_after + divisor, a_width)
                state['Q'] = state['Q'][:-1] + '0'
                add(f'Cycle {cycle}: A is negative, so set q0 = 0 and restore A', 'divide.restore', ['A', 'Q'])
            else:
                state['Q'] = state['Q'][:-1] + '1'
                add(f'Cycle {cycle}: A is not negative, so set q0 = 1', 'divide.quotient_bit', ['Q'])
        else:
            state['Q'] = state['Q'][:-1] + ('1' if a_after >= 0 else '0')
            add(f'Cycle {cycle}: A is {"not negative, q0 = 1" if a_after >= 0 else "negative, q0 = 0"}', 'divide.quotient_bit', ['Q'])
    if method == 'nonrestoring' and state['A'][0] == '1':
        state['A'] = _bits(_signed(state['A']) + divisor, a_width)
        add('Final remainder is negative, so add M once more', 'divide.final_restore', ['A'])
    state['quotient'], state['remainder'] = int(state['Q'], 2), _signed(state['A'])
    add(f'Quotient = {state["quotient"]}, remainder = {state["remainder"]}', 'divide.result', ['quotient', 'remainder'])
    return {'version': 1, 'domain': 'divide', 'steps': steps}


def check_divide(spec, answer):
    """spec: {dividend, divisor, width, method}; answer: {quotient, remainder} as integers or integer text."""
    final = divide_trace(spec['dividend'], spec['divisor'], spec['method'], spec['width'])['steps'][-1]['state']
    try:
        quotient, remainder = (_to_int(answer[k]) for k in ('quotient', 'remainder'))
    except (KeyError, TypeError, ValueError):
        return verdict(False, 0, None, 'invalid_format')
    q_ok, r_ok = quotient == final['quotient'], remainder == final['remainder']
    if q_ok and r_ok:
        return verdict(True, 1.0, None, None)
    partial = 0.5 * q_ok + 0.5 * r_ok
    return verdict(False, partial, None, 'remainder_wrong' if q_ok else 'quotient_wrong' if r_ok else 'both_wrong')
