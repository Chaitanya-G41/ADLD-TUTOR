"""Domain: flipflop. SR, D, JK, T latches and flip-flops; master-slave vs edge-triggered;
characteristic equations; timing diagram data; race-around / glitch demonstration.

explanation_keys emitted:
  flipflop.start           initial state loaded
  flipflop.sr.set          SR flip-flop: S=1, R=0 → Q becomes 1
  flipflop.sr.reset        SR flip-flop: S=0, R=1 → Q becomes 0
  flipflop.sr.hold         SR flip-flop: S=0, R=0 → Q unchanged
  flipflop.sr.invalid      SR flip-flop: S=1, R=1 → forbidden / indeterminate state
  flipflop.d.capture       D flip-flop: Q captures D on the active edge
  flipflop.jk.set          JK flip-flop: J=1, K=0 → Q becomes 1
  flipflop.jk.reset        JK flip-flop: J=0, K=1 → Q becomes 0
  flipflop.jk.hold         JK flip-flop: J=0, K=0 → Q unchanged
  flipflop.jk.toggle       JK flip-flop: J=1, K=1 → Q toggles
  flipflop.t.hold          T flip-flop: T=0 → Q unchanged
  flipflop.t.toggle        T flip-flop: T=1 → Q toggles
  flipflop.masterslave     JK master-slave: slave captures master on falling edge, preventing race-around

error_category values from check_flipflop:
  wrong_state        Q at the requested cycle does not match
  complement_given   the complement Q_bar was given instead of Q
  invalid_format     answer cannot be parsed as 0 or 1
"""

from steptrace import validate_trace
from grading import verdict

FF_TYPES = ('sr', 'd', 'jk', 't')
TRIGGERS = ('posedge', 'negedge', 'highlevel', 'masterslave')


def _validate_inputs(ff_type: str, inputs: list, trigger: str) -> None:
    if ff_type not in FF_TYPES:
        raise ValueError(f"ff_type must be one of {', '.join(FF_TYPES)!r}; got {ff_type!r}")
    if trigger not in TRIGGERS:
        raise ValueError(f"trigger must be one of {', '.join(TRIGGERS)!r}; got {trigger!r}")
    if not isinstance(inputs, list) or len(inputs) == 0:
        raise ValueError("inputs must be a non-empty list of dicts")
    required = {'sr': {'S', 'R'}, 'd': {'D'}, 'jk': {'J', 'K'}, 't': {'T'}}[ff_type]
    for i, inp in enumerate(inputs):
        if not isinstance(inp, dict):
            raise ValueError(f"inputs[{i}] must be a dict")
        missing = required - set(inp)
        if missing:
            raise ValueError(f"inputs[{i}] is missing keys {sorted(missing)}")
        for k, v in inp.items():
            if k in required and v not in (0, 1):
                raise ValueError(f"inputs[{i}][{k!r}] must be 0 or 1; got {v!r}")


def _q_bar(q: str) -> str:
    return "1" if q == "0" else "0"


def _sr_next(q: str, s: int, r: int) -> tuple[str, str]:
    """Return (Q_next, action). Characteristic eq: Q(t+1) = S + R'Q."""
    if s == 1 and r == 1:
        return ("_", "invalid")
    if s == 1:
        return ("1", "set")
    if r == 1:
        return ("0", "reset")
    return (q, "hold")


def _d_next(d: int) -> tuple[str, str]:
    return (str(d), "capture")


def _jk_next(q: str, j: int, k: int) -> tuple[str, str]:
    """Characteristic eq: Q(t+1) = J·Q' + K'·Q."""
    if j == 1 and k == 1:
        return (_q_bar(q), "toggle")
    if j == 1:
        return ("1", "set")
    if k == 1:
        return ("0", "reset")
    return (q, "hold")


def _t_next(q: str, t: int) -> tuple[str, str]:
    """Characteristic eq: Q(t+1) = T ⊕ Q."""
    if t == 1:
        return (_q_bar(q), "toggle")
    return (q, "hold")


def _explanation_key(ff_type: str, action: str, trigger: str) -> str:
    if trigger == 'masterslave' and ff_type == 'jk':
        return 'flipflop.masterslave'
    mapping = {
        'sr': {
            'set': 'flipflop.sr.set',
            'reset': 'flipflop.sr.reset',
            'hold': 'flipflop.sr.hold',
            'invalid': 'flipflop.sr.invalid',
        },
        'd': {
            'capture': 'flipflop.d.capture',
        },
        'jk': {
            'set': 'flipflop.jk.set',
            'reset': 'flipflop.jk.reset',
            'hold': 'flipflop.jk.hold',
            'toggle': 'flipflop.jk.toggle',
        },
        't': {
            'hold': 'flipflop.t.hold',
            'toggle': 'flipflop.t.toggle',
        },
    }
    return mapping[ff_type][action]


def flipflop_trace(ff_type: str, inputs: list, trigger: str = 'posedge') -> dict:
    """
    Produce a step trace for a flip-flop or latch.

    Parameters
    ----------
    ff_type : 'sr' | 'd' | 'jk' | 't'
    inputs  : list of dicts with signal values for each clock cycle
    trigger : 'posedge' | 'negedge' | 'highlevel' | 'masterslave'

    Returns a step trace (version 1, domain 'flipflop').
    Step 0 is the initial state. Each subsequent step is one clock cycle.
    """
    _validate_inputs(ff_type, inputs, trigger)

    q = "0"
    trigger_label = {
        'posedge': 'positive edge',
        'negedge': 'negative edge',
        'highlevel': 'high level (latch)',
        'masterslave': 'master-slave',
    }[trigger]

    # Build state keys depending on ff_type
    def _base_state(inp: dict, q_val: str) -> dict:
        state: dict = {}
        if ff_type == 'sr':
            state['S'] = str(inp.get('S', 0))
            state['R'] = str(inp.get('R', 0))
        elif ff_type == 'd':
            state['D'] = str(inp.get('D', 0))
        elif ff_type == 'jk':
            state['J'] = str(inp.get('J', 0))
            state['K'] = str(inp.get('K', 0))
        elif ff_type == 't':
            state['T'] = str(inp.get('T', 0))
        state['Q'] = q_val
        state['Q_bar'] = _q_bar(q_val) if q_val != '_' else '1'
        return state

    steps = []

    # Step 0: starting state (no inputs yet, Q=0)
    initial_state: dict = {}
    if ff_type == 'sr':
        initial_state = {'S': '0', 'R': '0', 'Q': '0', 'Q_bar': '1', 'action': 'start', 'cycle': 0}
    elif ff_type == 'd':
        initial_state = {'D': '0', 'Q': '0', 'Q_bar': '1', 'action': 'start', 'cycle': 0}
    elif ff_type == 'jk':
        initial_state = {'J': '0', 'K': '0', 'Q': '0', 'Q_bar': '1', 'action': 'start', 'cycle': 0}
    elif ff_type == 't':
        initial_state = {'T': '0', 'Q': '0', 'Q_bar': '1', 'action': 'start', 'cycle': 0}

    steps.append({
        'index': 0,
        'label': f'{ff_type.upper()} flip-flop ({trigger_label}): initial state',
        'state': initial_state,
        'changed': [],
        'explanation_key': 'flipflop.start',
    })

    for cycle, inp in enumerate(inputs, start=1):
        prev_q = q
        note = None

        if ff_type == 'sr':
            s, r = int(inp['S']), int(inp['R'])
            q_next, action = _sr_next(q, s, r)
        elif ff_type == 'd':
            d = int(inp['D'])
            q_next, action = _d_next(d)
        elif ff_type == 'jk':
            j, k = int(inp['J']), int(inp['K'])
            if trigger == 'masterslave' and j == 1 and k == 1:
                # In master-slave JK, J=K=1 toggles once per clock (master tracks during
                # high, slave captures on falling edge), preventing the race-around condition
                # that a pure level-sensitive latch would suffer.
                q_next, action = _jk_next(q, j, k)
                note = ('Master-slave prevents race-around: master tracks while clock is high, '
                        'slave captures on falling edge, so J=K=1 toggles exactly once.')
            else:
                q_next, action = _jk_next(q, j, k)
        elif ff_type == 't':
            t = int(inp['T'])
            q_next, action = _t_next(q, t)
        else:  # pragma: no cover
            raise ValueError(f"Unknown ff_type: {ff_type!r}")

        q = q_next
        q_bar = _q_bar(q) if q != '_' else '1'

        state: dict = {}
        if ff_type == 'sr':
            state = {'S': str(s), 'R': str(r), 'Q': q, 'Q_bar': q_bar, 'action': action, 'cycle': cycle}
        elif ff_type == 'd':
            state = {'D': str(d), 'Q': q, 'Q_bar': q_bar, 'action': action, 'cycle': cycle}
        elif ff_type == 'jk':
            state = {'J': str(j), 'K': str(k), 'Q': q, 'Q_bar': q_bar, 'action': action, 'cycle': cycle}
        elif ff_type == 't':
            state = {'T': str(t), 'Q': q, 'Q_bar': q_bar, 'action': action, 'cycle': cycle}

        changed = ['Q', 'Q_bar', 'action', 'cycle']
        if ff_type == 'sr':
            if str(s) != steps[-1]['state']['S']:
                changed.append('S')
            if str(r) != steps[-1]['state']['R']:
                changed.append('R')
        elif ff_type == 'd':
            if str(d) != steps[-1]['state']['D']:
                changed.append('D')
        elif ff_type == 'jk':
            if str(j) != steps[-1]['state']['J']:
                changed.append('J')
            if str(k) != steps[-1]['state']['K']:
                changed.append('K')
        elif ff_type == 't':
            if str(t) != steps[-1]['state']['T']:
                changed.append('T')

        # Only mark Q/Q_bar changed if they actually changed
        if q == prev_q:
            changed = [c for c in changed if c not in ('Q', 'Q_bar')]
        if action == steps[-1]['state']['action']:
            changed = [c for c in changed if c != 'action']

        # Deduplicate, preserve order
        seen = set()
        deduped = []
        for c in changed:
            if c not in seen:
                seen.add(c)
                deduped.append(c)
        changed = deduped

        input_parts = []
        if ff_type == 'sr':
            input_parts = [f'S={s}', f'R={r}']
        elif ff_type == 'd':
            input_parts = [f'D={d}']
        elif ff_type == 'jk':
            input_parts = [f'J={j}', f'K={k}']
        elif ff_type == 't':
            input_parts = [f'T={t}']

        label = f'Cycle {cycle}: {", ".join(input_parts)} → Q={q} ({action})'

        step: dict = {
            'index': cycle,
            'label': label,
            'state': state,
            'changed': changed,
            'explanation_key': _explanation_key(ff_type, action, trigger),
        }
        if note:
            step['note'] = note
        steps.append(step)

    trace = {'version': 1, 'domain': 'flipflop', 'steps': steps}
    validate_trace(trace)
    return trace


def check_flipflop(spec: dict, answer) -> dict:
    """
    Check a student's answer for the Q output at a specific cycle.

    Parameters
    ----------
    spec   : {'ff_type': str, 'inputs': [...], 'trigger': str, 'cycle': int}
    answer : '0', '1', 0, or 1 (integer or integer-valued text)

    Returns a verdict dict.
    """
    # Parse answer strictly
    if isinstance(answer, bool):
        return verdict(False, 0, None, 'invalid_format')
    if isinstance(answer, int) and answer in (0, 1):
        given = str(answer)
    elif isinstance(answer, float) and answer in (0.0, 1.0):
        given = str(int(answer))
    elif isinstance(answer, str) and answer.strip() in ('0', '1'):
        given = answer.strip()
    else:
        return verdict(False, 0, None, 'invalid_format')

    try:
        trace = flipflop_trace(spec['ff_type'], spec['inputs'], spec.get('trigger', 'posedge'))
    except (ValueError, KeyError, TypeError) as exc:
        return verdict(False, 0, None, 'invalid_format')

    cycle = spec.get('cycle', len(trace['steps']) - 1)
    if not isinstance(cycle, int) or isinstance(cycle, bool) or cycle < 0 or cycle >= len(trace['steps']):
        return verdict(False, 0, None, 'invalid_format')

    expected_q = trace['steps'][cycle]['state']['Q']

    if expected_q == '_':
        # Invalid state: any answer during forbidden state
        return verdict(False, 0, None, 'wrong_state')

    if given == expected_q:
        return verdict(True, 1.0, None, None)

    expected_q_bar = trace['steps'][cycle]['state']['Q_bar']
    if given == expected_q_bar:
        return verdict(False, 0.0, None, 'complement_given')

    return verdict(False, 0.0, None, 'wrong_state')
