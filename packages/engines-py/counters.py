"""Domain: counters. Ripple vs synchronous, Mod-N, self-correcting with lock-out, 74192 BCD.

Sources: Givone, Digital Principles and Design, Chapter 7 (ripple, synchronous, Mod-N,
self-correcting counters); RVCE Lab Manual Exp 6 (BCD counter), Exp 7 (4-6-7-3-1 counter,
74192 up/down BCD counter).

explanation_keys emitted:
  counters.start               initial state loaded
  counters.ripple              ripple (asynchronous) counter step — bits propagate
  counters.sync                synchronous counter step — all bits update together
  counters.mod                 Mod-N counter step — wraps at modulus
  counters.selfc               self-correcting counter step — invalid state detected and corrected
  counters.selfc.valid         self-correcting counter step — state is valid, advancing normally
  counters.ic74192.up          74192 BCD up-count step
  counters.ic74192.down        74192 BCD down-count step
  counters.carry               carry output generated (counter wraps from max to 0)
  counters.borrow              borrow output generated (74192 counts down past 0)

error_category values from check_counters:
  wrong_count       answer does not match expected count
  off_by_one        answer is off by exactly one (fence-post error or cycle vs state confusion)
  wrong_direction   student counted in the opposite direction
  invalid_format    answer is not a parseable integer
"""
import re

from grading import verdict

COUNTER_TYPES = ('ripple', 'sync', 'mod', 'selfc', 'ic74192')

# Explicit sequence for the RVCE Lab Exp 7 "4-6-7-3-1" self-correcting counter (mod=5).
_SELFC_MOD5_SEQ = [4, 6, 7, 3, 1]

# Any state not in _SELFC_MOD5_SEQ locks out to 4 (the starting state).
_SELFC_MOD5_VALID = set(_SELFC_MOD5_SEQ)


def _bits(value: int) -> str:
    return format(value & 0xF, '04b')


def _to_int(value):
    if isinstance(value, bool):
        raise ValueError('not an integer')
    if isinstance(value, int):
        return value
    if isinstance(value, float) and value.is_integer():
        return int(value)
    if isinstance(value, str) and re.fullmatch(r'[+-]?[0-9]+', value.strip()):
        return int(value.strip())
    raise ValueError('not an integer')


def _validate(counter_type, mod, cycles, direction, initial):
    if counter_type not in COUNTER_TYPES:
        raise ValueError(f"counter_type must be one of {', '.join(COUNTER_TYPES)}")
    if not isinstance(mod, int) or isinstance(mod, bool) or not 2 <= mod <= 16:
        raise ValueError('mod must be an integer from 2 to 16')
    if counter_type == 'ic74192' and mod != 10:
        raise ValueError('ic74192 is a BCD counter; mod must be 10')
    if not isinstance(cycles, int) or isinstance(cycles, bool) or not 1 <= cycles <= 64:
        raise ValueError('cycles must be an integer from 1 to 64')
    if direction not in ('up', 'down'):
        raise ValueError("direction must be 'up' or 'down'")
    if not isinstance(initial, int) or isinstance(initial, bool) or not 0 <= initial <= 15:
        raise ValueError('initial must be an integer from 0 to 15')


class _Steps:
    def __init__(self, state):
        self.state = state
        self.steps = []

    def add(self, label, key, changed, note=None):
        step = {
            'index': len(self.steps),
            'label': label,
            'state': dict(self.state),
            'changed': list(changed),
            'explanation_key': key,
        }
        if note:
            step['note'] = note
        self.steps.append(step)


def counters_trace(
    counter_type: str,
    mod: int,
    cycles: int = 16,
    direction: str = 'up',
    initial: int = 0,
) -> dict:
    """Return a step trace for the requested counter type.

    Args:
        counter_type: 'ripple', 'sync', 'mod', 'selfc', or 'ic74192'
        mod: modulus 2 to 16 (ic74192 must be 10)
        cycles: number of clock cycles to simulate, 1 to 64
        direction: 'up' or 'down'
        initial: starting count 0 to 15

    Returns:
        A versioned step trace dict ready for validate_trace.
    """
    _validate(counter_type, mod, cycles, direction, initial)
    build = {
        'ripple': _ripple,
        'sync': _sync,
        'mod': _mod,
        'selfc': _selfc,
        'ic74192': _ic74192,
    }[counter_type]
    return {'version': 1, 'domain': 'counters', 'steps': build(mod, cycles, direction, initial)}


# ---------------------------------------------------------------------------
# Individual builders
# ---------------------------------------------------------------------------

def _ripple(mod, cycles, direction, initial):
    """Ripple (asynchronous) counter.

    Tags which bits changed on each clock.  In a real ripple counter the flip-
    flops toggle in series starting from the LSB (Q0), but we show which bit
    positions change each cycle so the student can see the propagation pattern.
    Bit numbering: 0 = MSB (Q3), 3 = LSB (Q0).
    """
    count = initial & 0xF
    state = {
        'Q': _bits(count),
        'count': count,
        'carry_out': '0',
        'borrow_out': '0',
        'invalid_state': False,
        'cycle': 0,
        'propagation': [],
    }
    s = _Steps(state)
    s.add(f'Load initial count {count}', 'counters.start', [])

    for cycle in range(1, cycles + 1):
        prev = count
        if direction == 'up':
            count = (count + 1) % (1 << 4)
        else:
            count = (count - 1) % (1 << 4)

        # Find which bits changed and in what order they would toggle in a ripple
        # counter (LSB first, each higher bit toggles only when the bit below it
        # wraps, so the first transition is always at bit 3).
        changed_bits = []
        xor = prev ^ count
        # Walk from LSB (position 3) to MSB (position 0)
        for bit_pos in range(3, -1, -1):
            if xor & (1 << bit_pos):
                changed_bits.append(3 - bit_pos)  # 0=MSB, 3=LSB

        carry = '1' if (direction == 'up' and prev == (mod - 1) and count == 0) or \
                       (direction == 'up' and prev == 15 and mod == 16 and count == 0) else '0'

        s.state['Q'] = _bits(count)
        s.state['count'] = count
        s.state['carry_out'] = carry
        s.state['cycle'] = cycle
        s.state['propagation'] = changed_bits

        changed_keys = ['Q', 'count', 'cycle', 'propagation']
        if carry == '1':
            changed_keys.append('carry_out')

        note = f'Bits that toggle (LSB first): {changed_bits}' if changed_bits else None
        s.add(f'Clock {cycle}: count {prev} \u2192 {count}', 'counters.ripple', changed_keys, note)

    return s.steps


def _sync(mod, cycles, direction, initial):
    """Synchronous counter — all flip-flops update on the same clock edge."""
    count = initial & 0xF
    state = {
        'Q': _bits(count),
        'count': count,
        'carry_out': '0',
        'borrow_out': '0',
        'invalid_state': False,
        'cycle': 0,
        'propagation': [],
    }
    s = _Steps(state)
    s.add(f'Load initial count {count}', 'counters.start', [])

    for cycle in range(1, cycles + 1):
        prev = count
        if direction == 'up':
            count = (count + 1) % (1 << 4)
        else:
            count = (count - 1) % (1 << 4)

        carry = '1' if direction == 'up' and prev == mod - 1 and count == 0 else '0'
        # For 4-bit full range the carry fires when wrapping from 15 to 0
        if mod == 16 and direction == 'up' and prev == 15:
            carry = '1'

        s.state['Q'] = _bits(count)
        s.state['count'] = count
        s.state['carry_out'] = carry
        s.state['cycle'] = cycle
        s.state['propagation'] = []

        changed_keys = ['Q', 'count', 'cycle']
        if carry != s.steps[-1]['state']['carry_out']:
            changed_keys.append('carry_out')

        s.add(f'Clock {cycle}: count {prev} \u2192 {count}', 'counters.sync', changed_keys)

    return s.steps


def _mod(mod, cycles, direction, initial):
    """Mod-N counter: counts 0 to mod-1 then resets."""
    # Clamp initial to valid range
    count = initial % mod
    state = {
        'Q': _bits(count),
        'count': count,
        'carry_out': '0',
        'borrow_out': '0',
        'invalid_state': False,
        'cycle': 0,
        'propagation': [],
    }
    s = _Steps(state)
    s.add(f'Load initial count {count} (Mod-{mod})', 'counters.start', [])

    for cycle in range(1, cycles + 1):
        prev = count
        if direction == 'up':
            count = (count + 1) % mod
        else:
            count = (count - 1) % mod

        carry = '1' if direction == 'up' and prev == mod - 1 else '0'
        borrow = '1' if direction == 'down' and prev == 0 else '0'

        s.state['Q'] = _bits(count)
        s.state['count'] = count
        s.state['carry_out'] = carry
        s.state['borrow_out'] = borrow
        s.state['cycle'] = cycle
        s.state['propagation'] = []

        changed_keys = ['Q', 'count', 'cycle']
        if carry != s.steps[-1]['state']['carry_out']:
            changed_keys.append('carry_out')
        if borrow != s.steps[-1]['state']['borrow_out']:
            changed_keys.append('borrow_out')

        s.add(f'Clock {cycle}: count {prev} \u2192 {count}', 'counters.mod', changed_keys)

    return s.steps


def _selfc_next(mod, count):
    """Return (next_count, next_is_invalid) for a self-correcting counter.

    For mod=5 the explicit sequence [4,6,7,3,1] from RVCE Lab Exp 7 is used.
    For mod=10 (BCD) any state >= 10 is invalid and locks out to 0.
    For other mod values, any state >= mod is invalid and locks out to 0.

    Returns:
        (next_count, next_is_invalid) — the state after the next clock edge
        and whether *that* next state is itself invalid.
    """
    if mod == 5:
        seq = _SELFC_MOD5_SEQ
        if count in _SELFC_MOD5_VALID:
            idx = seq.index(count)
            next_count = seq[(idx + 1) % len(seq)]
        else:
            next_count = seq[0]  # lock-out to start of sequence
        return next_count, next_count not in _SELFC_MOD5_VALID
    else:
        if count >= mod:
            next_count = 0  # invalid state: lock-out to 0
        else:
            next_count = (count + 1) % mod
        return next_count, next_count >= mod


def _selfc(mod, cycles, direction, initial):
    """Self-correcting counter.

    States outside the valid sequence are detected and immediately corrected on
    the next clock.  For mod=5, the RVCE Lab Exp 7 sequence [4,6,7,3,1] is used.
    For mod=10 (BCD), states 10-15 are invalid and transition to 0.
    """
    count = initial
    is_invalid = False
    if mod == 5:
        is_invalid = count not in _SELFC_MOD5_VALID
    else:
        is_invalid = count >= mod

    state = {
        'Q': _bits(count),
        'count': count,
        'carry_out': '0',
        'borrow_out': '0',
        'invalid_state': is_invalid,
        'cycle': 0,
        'propagation': [],
    }
    s = _Steps(state)
    start_note = 'Invalid state detected; will be corrected on first clock.' if is_invalid else None
    s.add(f'Load initial count {count}', 'counters.start', [], start_note)

    for cycle in range(1, cycles + 1):
        prev = count
        prev_is_invalid = is_invalid
        count, is_invalid = _selfc_next(mod, prev)

        carry = '0'
        # carry fires on wrap around the valid sequence (only from valid states)
        if not prev_is_invalid:
            if mod == 5:
                # carry on wrap: 1 -> 4 (last valid state to first)
                if prev == 1 and count == 4:
                    carry = '1'
            else:
                if prev == mod - 1 and count == 0:
                    carry = '1'

        s.state['Q'] = _bits(count)
        s.state['count'] = count
        s.state['carry_out'] = carry
        s.state['invalid_state'] = is_invalid
        s.state['cycle'] = cycle
        s.state['propagation'] = []

        changed_keys = ['Q', 'count', 'cycle']
        if is_invalid != s.steps[-1]['state']['invalid_state']:
            changed_keys.append('invalid_state')
        if carry != s.steps[-1]['state']['carry_out']:
            changed_keys.append('carry_out')

        if prev_is_invalid:
            key = 'counters.selfc'
            label = f'Clock {cycle}: invalid state {prev} \u2192 corrected to {count}'
        elif is_invalid:
            key = 'counters.selfc'
            label = f'Clock {cycle}: state {count} is invalid (will correct next clock)'
        else:
            key = 'counters.selfc.valid'
            label = f'Clock {cycle}: count {prev} \u2192 {count}'

        s.add(label, key, changed_keys)

    return s.steps


def _ic74192(mod, cycles, direction, initial):
    """Model of the 74192 BCD up/down counter (RVCE Lab Exp 7).

    BCD range 0-9.  Carry output is active on the clock that wraps from 9 to 0
    (up direction).  Borrow output is active on the clock that wraps from 0 to 9
    (down direction).
    """
    count = initial % 10  # BCD: clamp to valid range
    state = {
        'Q': _bits(count),
        'count': count,
        'carry_out': '0',
        'borrow_out': '0',
        'invalid_state': False,
        'cycle': 0,
        'propagation': [],
    }
    s = _Steps(state)
    s.add(f'Load initial BCD count {count}', 'counters.start', [])

    for cycle in range(1, cycles + 1):
        prev = count
        if direction == 'up':
            count = (count + 1) % 10
            carry = '1' if prev == 9 else '0'
            borrow = '0'
            key = 'counters.ic74192.up'
        else:
            count = (count - 1) % 10
            carry = '0'
            borrow = '1' if prev == 0 else '0'
            key = 'counters.ic74192.down'

        s.state['Q'] = _bits(count)
        s.state['count'] = count
        s.state['carry_out'] = carry
        s.state['borrow_out'] = borrow
        s.state['cycle'] = cycle
        s.state['propagation'] = []

        changed_keys = ['Q', 'count', 'cycle']
        if carry != s.steps[-1]['state']['carry_out']:
            changed_keys.append('carry_out')
        if borrow != s.steps[-1]['state']['borrow_out']:
            changed_keys.append('borrow_out')

        note = None
        if carry == '1':
            note = 'Carry output active: counter wrapped 9 \u2192 0.'
        elif borrow == '1':
            note = 'Borrow output active: counter wrapped 0 \u2192 9.'

        s.add(f'Clock {cycle}: BCD {prev} \u2192 {count}', key, changed_keys, note)

    return s.steps


# ---------------------------------------------------------------------------
# Checker
# ---------------------------------------------------------------------------

def check_counters(spec: dict, answer) -> dict:
    """Check a student's answer for the counter value at a given cycle.

    spec keys: counter_type, mod, direction, initial, cycle
    answer: integer or integer text — the expected count at spec['cycle']
    """
    try:
        ct = spec['counter_type']
        mod = int(spec['mod'])
        direction = spec.get('direction', 'up')
        initial = int(spec.get('initial', 0))
        cycle = int(spec['cycle'])
    except (KeyError, TypeError, ValueError) as exc:
        raise ValueError(f'Invalid spec: {exc}') from exc

    try:
        given = _to_int(answer)
    except ValueError:
        return verdict(False, 0, None, 'invalid_format')

    # Build the trace up to the requested cycle
    trace = counters_trace(ct, mod, cycle, direction, initial)
    # The last step is the state after `cycle` clocks
    expected = trace['steps'][-1]['state']['count']

    if given == expected:
        return verdict(True, 1.0, None, None)

    # Classify the error
    # Check if they went the wrong direction
    opposite = 'down' if direction == 'up' else 'up'
    try:
        opp_trace = counters_trace(ct, mod, cycle, opposite, initial)
        opp_expected = opp_trace['steps'][-1]['state']['count']
        if given == opp_expected:
            return verdict(False, 0.0, None, 'wrong_direction')
    except ValueError:
        pass

    # Off by one (cycle vs state confusion — counted one too many or too few)
    if abs(given - expected) == 1 or given == expected - 1 or given == expected + 1:
        return verdict(False, 0.0, None, 'off_by_one')

    return verdict(False, 0.0, None, 'wrong_count')
