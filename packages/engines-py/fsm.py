"""Domain: fsm. Mealy and Moore FSM analysis, sequence detector stepping, and implication-table reduction.

explanation_keys emitted:
  fsm.start                        initial state loaded, no input consumed yet
  fsm.mealy.transition             one Mealy step: output depends on state and input
  fsm.moore.transition             one Moore step: output depends only on the new state
  fsm.implication.init             implication table initialised with all state pairs marked unknown
  fsm.implication.output_check     pairs with differing outputs marked distinguishable (X)
  fsm.implication.propagate        iterative marking of pairs whose required transitions lead to X pairs
  fsm.implication.result           final equivalent pairs and reduced state set identified

error_category values from check_fsm:
  wrong_output     the output sequence does not match
  wrong_state      the final state does not match
  off_by_one       the output sequence is correct but shifted by one position
  invalid_format   the answer could not be parsed as expected
"""

from steptrace import validate_trace
from grading import verdict


# ---------------------------------------------------------------------------
# Input validation helpers
# ---------------------------------------------------------------------------

def _validate_fsm(machine_type, states, transitions, output_map):
    """Validate the structural parts of an FSM specification (without initial_state)."""
    if machine_type not in ('mealy', 'moore'):
        raise ValueError("machine_type must be 'mealy' or 'moore'")
    if not isinstance(states, list) or not states:
        raise ValueError('states must be a non-empty list')
    for s in states:
        if not isinstance(s, str) or not s:
            raise ValueError('Each state must be a non-empty string')
    if not isinstance(transitions, dict):
        raise ValueError('transitions must be a dict')
    for state, edges in transitions.items():
        if state not in states:
            raise ValueError(f'transitions key {state!r} is not in states')
        if not isinstance(edges, dict):
            raise ValueError(f'transitions[{state!r}] must be a dict')
        for inp, nxt in edges.items():
            if inp not in ('0', '1'):
                raise ValueError(f'Input key {inp!r} in transitions[{state!r}] must be "0" or "1"')
            if nxt not in states:
                raise ValueError(f'transitions[{state!r}][{inp!r}] = {nxt!r} is not in states')
    if not isinstance(output_map, dict):
        raise ValueError('output_map must be a dict')
    if machine_type == 'moore':
        for state in states:
            if state not in output_map:
                raise ValueError(f'output_map missing entry for state {state!r} (Moore machine)')
            if str(output_map[state]) not in ('0', '1'):
                raise ValueError(f'output_map[{state!r}] must be "0" or "1"')
    else:
        for state in states:
            if state not in output_map:
                raise ValueError(f'output_map missing entry for state {state!r} (Mealy machine)')
            if not isinstance(output_map[state], dict):
                raise ValueError(f'output_map[{state!r}] must be a dict for Mealy machine')
            for inp in ('0', '1'):
                if inp not in output_map[state]:
                    raise ValueError(f'output_map[{state!r}] missing key {inp!r} (Mealy machine)')
                if str(output_map[state][inp]) not in ('0', '1'):
                    raise ValueError(f'output_map[{state!r}][{inp!r}] must be "0" or "1"')


def _validate_initial(states, initial_state):
    if initial_state not in states:
        raise ValueError(f'initial_state {initial_state!r} is not in states')


# ---------------------------------------------------------------------------
# Utility
# ---------------------------------------------------------------------------

def _all_pairs(states):
    result = []
    for i in range(len(states)):
        for j in range(i + 1, len(states)):
            result.append((states[i], states[j]))
    return result


def _pair_key(s1, s2):
    return f'{s1}-{s2}'


# ---------------------------------------------------------------------------
# Public functions
# ---------------------------------------------------------------------------

def fsm_trace(machine_type, states, transitions, initial_state, input_sequence, output_map):
    """Produce a step trace for a Mealy or Moore FSM consuming input_sequence.

    Step 0: initial state, no input consumed yet. changed = [].
    Steps 1..n: each consumes one input bit and records the resulting state and output.
    """
    _validate_fsm(machine_type, states, transitions, output_map)
    _validate_initial(states, initial_state)
    if not isinstance(input_sequence, list):
        raise ValueError('input_sequence must be a list of integers')
    for bit in input_sequence:
        if bit not in (0, 1):
            raise ValueError('Each element of input_sequence must be 0 or 1')

    def _moore_output(state):
        return str(output_map[state])

    def _mealy_output(state, inp):
        return str(output_map[state][inp])

    # Step 0: initial state
    if machine_type == 'moore':
        init_output = _moore_output(initial_state)
    else:
        init_output = '-'

    steps = [{
        'index': 0,
        'label': 'Initial state',
        'state': {
            'state': initial_state,
            'input': '-',
            'next_state': initial_state,
            'output': init_output,
            'cycle': 0,
        },
        'changed': [],
        'explanation_key': 'fsm.start',
    }]

    current = initial_state
    for i, bit in enumerate(input_sequence):
        inp = str(bit)
        next_state = transitions[current][inp]
        if machine_type == 'moore':
            output = _moore_output(next_state)
            key = 'fsm.moore.transition'
        else:
            output = _mealy_output(current, inp)
            key = 'fsm.mealy.transition'

        prev_state = steps[-1]['state']
        new_state_obj = {
            'state': next_state,
            'input': inp,
            'next_state': next_state,
            'output': output,
            'cycle': i + 1,
        }
        changed = [k for k in new_state_obj if new_state_obj[k] != prev_state.get(k)]

        steps.append({
            'index': i + 1,
            'label': f'Cycle {i + 1}: input {inp} \u2192 {next_state}, output {output}',
            'state': new_state_obj,
            'changed': changed,
            'explanation_key': key,
        })
        current = next_state

    return validate_trace({'version': 1, 'domain': 'fsm', 'steps': steps})


def fsm_implication(machine_type, states, transitions, output_map):
    """Produce a step trace of the implication-table state-minimisation procedure.

    Steps:
      0 – table initialised with all pairs marked '?' (not yet decided)
      1 – pairs with differing outputs marked 'X' (output_check)
      2..n – one step per propagation round that marks new pairs (propagate)
      last – final equivalent pairs and reduced state set (result)
    """
    _validate_fsm(machine_type, states, transitions, output_map)

    pairs = _all_pairs(states)
    table = {_pair_key(s1, s2): '?' for s1, s2 in pairs}

    def _output_for(state, inp=None):
        if machine_type == 'moore':
            return str(output_map[state])
        return str(output_map[state][inp]) if inp is not None else None

    steps = []

    def _add(label, phase, table_snap, equiv_pairs, reduced):
        idx = len(steps)
        steps.append({
            'index': idx,
            'label': label,
            'state': {
                'table': dict(table_snap),
                'phase': phase,
                'equivalent_pairs': list(equiv_pairs),
                'reduced_states': list(reduced),
            },
            'changed': [] if idx == 0 else ['table', 'equivalent_pairs', 'reduced_states'],
            'explanation_key': f'fsm.implication.{phase}',
        })

    # Step 0: initialise
    _add('Initialise implication table', 'init', table, [], [])

    # Step 1: output check
    if machine_type == 'moore':
        for s1, s2 in pairs:
            if _output_for(s1) != _output_for(s2):
                table[_pair_key(s1, s2)] = 'X'
    else:
        for s1, s2 in pairs:
            for inp in ('0', '1'):
                if _output_for(s1, inp) != _output_for(s2, inp):
                    table[_pair_key(s1, s2)] = 'X'
                    break

    _add('Mark pairs with differing outputs as distinguishable', 'output_check', table, [], [])

    # Steps 2..n: iterative propagation
    any_changed = True
    while any_changed:
        any_changed = False
        for s1, s2 in pairs:
            pk = _pair_key(s1, s2)
            if table[pk] == 'X':
                continue
            for inp in ('0', '1'):
                n1 = transitions[s1][inp]
                n2 = transitions[s2][inp]
                if n1 == n2:
                    continue
                i1, i2 = states.index(n1), states.index(n2)
                if i1 > i2:
                    n1, n2 = n2, n1
                if table[_pair_key(n1, n2)] == 'X':
                    table[pk] = 'X'
                    any_changed = True
                    break
        if any_changed:
            _add('Propagate: mark pairs whose implied transitions lead to X',
                 'propagate', table, [], [])

    # Mark remaining '?' as 'eq'
    for k in table:
        if table[k] == '?':
            table[k] = 'eq'

    equiv_pairs = [k for k, v in table.items() if v == 'eq']

    # Union-find for reduced state set
    parent = {s: s for s in states}

    def find(x):
        while parent[x] != x:
            parent[x] = parent[parent[x]]
            x = parent[x]
        return x

    def union(x, y):
        parent[find(x)] = find(y)

    for s1, s2 in pairs:
        if table[_pair_key(s1, s2)] == 'eq':
            union(s1, s2)

    reduced = []
    for s in states:
        root = find(s)
        if root not in reduced:
            reduced.append(root)

    _add('Implication table complete: equivalent and distinguishable pairs identified',
         'result', table, equiv_pairs, reduced)

    return validate_trace({'version': 1, 'domain': 'fsm', 'steps': steps})


def check_fsm(spec, answer):
    """Check a student answer against the FSM specification.

    spec keys: machine_type, states, transitions, initial_state, input_sequence, output_map, question
    question: 'output_sequence' | 'final_state'
    answer: for output_sequence: a string of 0s and 1s; for final_state: a state name string
    """
    try:
        trace = fsm_trace(
            spec['machine_type'], spec['states'], spec['transitions'],
            spec['initial_state'], spec['input_sequence'], spec['output_map'],
        )
    except (KeyError, ValueError, TypeError):
        return verdict(False, 0.0, None, 'invalid_format')

    question = spec.get('question', 'output_sequence')
    steps = trace['steps']
    final_state = steps[-1]['state']['state']

    if question == 'final_state':
        if not isinstance(answer, str) or answer.strip() not in spec['states']:
            return verdict(False, 0.0, None, 'invalid_format')
        if answer.strip() == final_state:
            return verdict(True, 1.0, None, None)
        return verdict(False, 0.0, None, 'wrong_state')

    # question == 'output_sequence'
    if not isinstance(answer, str):
        return verdict(False, 0.0, None, 'invalid_format')
    cleaned = answer.strip().replace(' ', '')
    if not all(c in '01' for c in cleaned):
        return verdict(False, 0.0, None, 'invalid_format')

    expected_outputs = ''.join(
        s['state']['output'] for s in steps[1:] if s['state']['output'] != '-'
    )

    if cleaned == expected_outputs:
        return verdict(True, 1.0, None, None)

    # Detect off-by-one: student output is a pure one-step shift of the expected sequence.
    # We require that the overlapping part matches AND at least two positions differ overall,
    # so a sequence that differs in only one bit (Hamming distance 1) is classified as
    # wrong_output rather than a timing error.
    n = len(expected_outputs)
    if len(cleaned) == n and n >= 4:
        def _hamming(a, b):
            return sum(x != y for x, y in zip(a, b))

        # Shift right: student output starts from one step later; last n-1 chars match expected[1:]
        if cleaned[0:n - 1] == expected_outputs[1:] and _hamming(cleaned, expected_outputs) >= 2:
            return verdict(False, 0.0, None, 'off_by_one')
        # Shift left: student included an extra step at start; first n-1 chars match expected[0:n-1]
        if cleaned[1:] == expected_outputs[0:n - 1] and _hamming(cleaned, expected_outputs) >= 2:
            return verdict(False, 0.0, None, 'off_by_one')

    return verdict(False, 0.0, None, 'wrong_output')
