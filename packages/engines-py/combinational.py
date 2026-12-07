"""Domain: combinational. Comparator (1/2/4-bit), decoder (2:4, 3:8), priority encoder (4:2, 8:3),
and multiplexer as function generator (tabular method).

explanation_keys emitted:
  combinational.comparator.setup     inputs loaded, bit-by-bit comparison begins
  combinational.comparator.bit       one bit position compared (equal / A>B / A<B)
  combinational.comparator.result    final comparison outputs (EQ, GT, LT)
  combinational.decoder.setup        address inputs loaded
  combinational.decoder.output       which output line goes high
  combinational.encoder.setup        input lines loaded, priority resolution begins
  combinational.encoder.priority     highest active input found (or not)
  combinational.encoder.output       encoded binary output + valid flag
  combinational.mux.setup            truth table loaded for function generation
  combinational.mux.select           one select combination shown with the data input it needs
  combinational.mux.result           full data input wiring for the MUX to implement the function

error_category values from check_combinational:
  wrong_output         output bits are incorrect
  wrong_priority       wrong input chosen by priority encoder
  wrong_mux_inputs     data inputs to the MUX are incorrect
  invalid_format       cannot parse input
"""

from grading import verdict

CIRCUITS = (
    'comparator_1', 'comparator_2', 'comparator_4',
    'decoder_2_4', 'decoder_3_8',
    'encoder_4_2', 'encoder_8_3',
    'mux_function',
)


# ---------------------------------------------------------------------------
# Validation helpers
# ---------------------------------------------------------------------------

def _require_binary(value, name, length):
    if not isinstance(value, str) or len(value) != length or not all(c in '01' for c in value):
        raise ValueError(f'{name} must be a binary string of length {length}')


def _validate_inputs(circuit, inputs):
    if not isinstance(inputs, dict):
        raise ValueError('inputs must be a dict')
    if circuit == 'comparator_1':
        _require_binary(inputs.get('A'), 'A', 1)
        _require_binary(inputs.get('B'), 'B', 1)
    elif circuit == 'comparator_2':
        _require_binary(inputs.get('A'), 'A', 2)
        _require_binary(inputs.get('B'), 'B', 2)
    elif circuit == 'comparator_4':
        _require_binary(inputs.get('A'), 'A', 4)
        _require_binary(inputs.get('B'), 'B', 4)
    elif circuit == 'decoder_2_4':
        _require_binary(inputs.get('address'), 'address', 2)
    elif circuit == 'decoder_3_8':
        _require_binary(inputs.get('address'), 'address', 3)
    elif circuit == 'encoder_4_2':
        _require_binary(inputs.get('inputs'), 'inputs', 4)
    elif circuit == 'encoder_8_3':
        _require_binary(inputs.get('inputs'), 'inputs', 8)
    elif circuit == 'mux_function':
        variables = inputs.get('variables')
        if variables != 4:
            raise ValueError('mux_function only supports variables=4')
        minterms = inputs.get('minterms')
        if not isinstance(minterms, list) or any(not isinstance(m, int) or m < 0 or m > 15 for m in minterms):
            raise ValueError('minterms must be a list of integers from 0 to 15')
    else:
        raise ValueError(f"circuit must be one of {', '.join(CIRCUITS)}")


# ---------------------------------------------------------------------------
# Step recorder
# ---------------------------------------------------------------------------

class _Steps:
    def __init__(self, state):
        self.state = state
        self.steps = []

    def add(self, label, key, changed, note=None):
        step = dict(index=len(self.steps), label=label, state=dict(self.state),
                    changed=list(changed), explanation_key=key)
        if note:
            step['note'] = note
        self.steps.append(step)


# ---------------------------------------------------------------------------
# Comparator
# ---------------------------------------------------------------------------

def _comparator(a_bits, b_bits):
    n = len(a_bits)
    s = _Steps(dict(A=a_bits, B=b_bits, bits=n, EQ=None, GT=None, LT=None))
    s.add(f'Load A = {a_bits}, B = {b_bits}; compare bit by bit from MSB', 'combinational.comparator.setup', [])

    running = 'EQ'  # first mismatch determines outcome; EQ until then
    for i in range(n):
        bit_pos = n - 1 - i  # human-readable: MSB is position n-1
        a_bit = a_bits[i]
        b_bit = b_bits[i]
        if a_bit == b_bit:
            result = 'EQ'
        elif a_bit == '1':
            result = 'GT'
        else:
            result = 'LT'
        if running == 'EQ' and result != 'EQ':
            running = result
        s.state['bit'] = bit_pos
        s.state['A_bit'] = a_bit
        s.state['B_bit'] = b_bit
        s.state['result'] = result
        s.add(
            f'Bit {bit_pos}: A={a_bit}, B={b_bit} → {result}',
            'combinational.comparator.bit',
            ['bit', 'A_bit', 'B_bit', 'result'],
        )

    eq = running == 'EQ'
    gt = running == 'GT'
    lt = running == 'LT'
    s.state['A'] = a_bits
    s.state['B'] = b_bits
    s.state['bits'] = n
    s.state['EQ'] = '1' if eq else '0'
    s.state['GT'] = '1' if gt else '0'
    s.state['LT'] = '1' if lt else '0'
    s.add(
        f'Result: EQ={s.state["EQ"]}, GT={s.state["GT"]}, LT={s.state["LT"]}',
        'combinational.comparator.result',
        ['EQ', 'GT', 'LT'],
    )
    return s.steps


# ---------------------------------------------------------------------------
# Decoder
# ---------------------------------------------------------------------------

def _decoder(address):
    m = len(address)
    n_outputs = 1 << m
    outputs_init = '0' * n_outputs
    s = _Steps(dict(address=address, outputs=outputs_init))
    s.add(f'Load address = {address}; all outputs low', 'combinational.decoder.setup', [])

    active = int(address, 2)
    # Build the output string: MSB is output n_outputs-1, LSB is output 0.
    outputs = list('0' * n_outputs)
    outputs[n_outputs - 1 - active] = '1'
    output_str = ''.join(outputs)
    s.state['active_line'] = active
    s.state['outputs'] = output_str
    s.add(
        f'Address {address} = {active}: output line {active} goes high',
        'combinational.decoder.output',
        ['active_line', 'outputs'],
    )
    return s.steps


# ---------------------------------------------------------------------------
# Priority encoder
# ---------------------------------------------------------------------------

def _encoder(input_bits):
    n = len(input_bits)         # 4 or 8
    out_bits = n.bit_length() - 1  # 2 or 3

    s = _Steps(dict(inputs=input_bits, encoded=None, valid=None))
    s.add(
        f'Load inputs = {input_bits}; check from highest priority (MSB) downward',
        'combinational.encoder.setup',
        [],
    )

    # MSB of input_bits string is the highest-priority input.
    # Input line index: position 0 in string -> line n-1
    highest = -1
    for i in range(n):
        line_index = n - 1 - i  # line index (0 = LSB line)
        active = input_bits[i] == '1'
        s.state['checking'] = line_index
        s.state['active'] = active
        s.add(
            f'Check line {line_index}: {"active" if active else "inactive"}',
            'combinational.encoder.priority',
            ['checking', 'active'],
        )
        if active and highest == -1:
            highest = line_index

    if highest >= 0:
        encoded = format(highest, f'0{out_bits}b')
        valid = '1'
    else:
        encoded = '0' * out_bits
        valid = '0'

    s.state['inputs'] = input_bits
    s.state['encoded'] = encoded
    s.state['valid'] = valid
    s.add(
        f'Encoded output = {encoded}, valid = {valid}' + (f' (line {highest})' if highest >= 0 else ' (no active input)'),
        'combinational.encoder.output',
        ['encoded', 'valid'],
    )
    return s.steps


# ---------------------------------------------------------------------------
# MUX as function generator (8:1 MUX for 4-variable function)
# ---------------------------------------------------------------------------

def _mux_function(minterms, variables):
    # variables must be 4 (checked in validation).
    # Select lines = A, B, C (3 MSBs of the 4-variable index).
    # Data variable = D (LSB).
    minterms_set = set(minterms)
    select_vars = ['A', 'B', 'C']
    data_var = 'D'

    s = _Steps(dict(
        minterms=list(minterms),
        variables=variables,
        select_vars=select_vars,
        data_var=data_var,
        table=None,
    ))
    s.add('Load minterms; identify select lines A,B,C and data variable D', 'combinational.mux.setup', [])

    data_inputs = []
    for sel in range(8):
        # sel encodes (A, B, C): minterm for D=0 is sel*2, D=1 is sel*2+1
        minterm_d0 = sel * 2
        minterm_d1 = sel * 2 + 1
        f_d0 = 1 if minterm_d0 in minterms_set else 0
        f_d1 = 1 if minterm_d1 in minterms_set else 0
        if f_d0 == 0 and f_d1 == 0:
            di = '0'
        elif f_d0 == 1 and f_d1 == 1:
            di = '1'
        elif f_d0 == 1 and f_d1 == 0:
            di = "D'"
        else:
            di = 'D'
        data_inputs.append(di)
        sel_bits = format(sel, '03b')
        s.state['select'] = sel_bits
        s.state['minterm_d0'] = minterm_d0
        s.state['minterm_d1'] = minterm_d1
        s.state['f_d0'] = f_d0
        s.state['f_d1'] = f_d1
        s.state['data_input'] = di
        s.add(
            f'Select {sel_bits}: minterms {minterm_d0}(D=0)={f_d0}, {minterm_d1}(D=1)={f_d1} → I{sel}={di}',
            'combinational.mux.select',
            ['select', 'minterm_d0', 'minterm_d1', 'f_d0', 'f_d1', 'data_input'],
        )

    s.state['minterms'] = list(minterms)
    s.state['data_inputs'] = data_inputs
    s.add(
        f'Data inputs I0–I7: {", ".join(data_inputs)}',
        'combinational.mux.result',
        ['data_inputs'],
    )
    return s.steps


# ---------------------------------------------------------------------------
# Public API
# ---------------------------------------------------------------------------

def combinational_trace(circuit, inputs):
    """Return a step trace for the given combinational circuit and inputs."""
    if circuit not in CIRCUITS:
        raise ValueError(f"circuit must be one of {', '.join(CIRCUITS)}")
    _validate_inputs(circuit, inputs)

    if circuit.startswith('comparator_'):
        return {'version': 1, 'domain': 'combinational',
                'steps': _comparator(inputs['A'], inputs['B'])}
    if circuit.startswith('decoder_'):
        return {'version': 1, 'domain': 'combinational',
                'steps': _decoder(inputs['address'])}
    if circuit.startswith('encoder_'):
        return {'version': 1, 'domain': 'combinational',
                'steps': _encoder(inputs['inputs'])}
    # mux_function
    return {'version': 1, 'domain': 'combinational',
            'steps': _mux_function(inputs['minterms'], inputs['variables'])}


def check_combinational(spec, answer):
    """Check a student's answer for a combinational circuit question.

    spec: {"circuit": ..., "inputs": {...}}
    answer: dict with keys appropriate to the circuit type
    """
    if not isinstance(spec, dict) or 'circuit' not in spec or 'inputs' not in spec:
        return verdict(False, 0, None, 'invalid_format')

    circuit = spec['circuit']
    try:
        trace = combinational_trace(circuit, spec['inputs'])
    except (ValueError, TypeError):
        return verdict(False, 0, None, 'invalid_format')

    if not isinstance(answer, dict):
        return verdict(False, 0, None, 'invalid_format')

    final = trace['steps'][-1]['state']

    if circuit.startswith('comparator_'):
        for key in ('EQ', 'GT', 'LT'):
            expected = final[key]
            given = answer.get(key)
            if given is None:
                return verdict(False, 0, None, 'invalid_format')
            if str(given).strip() != expected:
                return verdict(False, 0, None, 'wrong_output')
        return verdict(True, 1.0, None, None)

    if circuit.startswith('decoder_'):
        expected = final['outputs']
        given = answer.get('outputs')
        if given is None:
            return verdict(False, 0, None, 'invalid_format')
        if str(given).strip() != expected:
            return verdict(False, 0, None, 'wrong_output')
        return verdict(True, 1.0, None, None)

    if circuit.startswith('encoder_'):
        for key in ('encoded', 'valid'):
            expected = final[key]
            given = answer.get(key)
            if given is None:
                return verdict(False, 0, None, 'invalid_format')
            if str(given).strip() != expected:
                # Distinguish wrong priority from wrong output
                if key == 'encoded' and str(given).strip() != expected:
                    return verdict(False, 0, None, 'wrong_priority')
                return verdict(False, 0, None, 'wrong_output')
        return verdict(True, 1.0, None, None)

    # mux_function
    expected = final['data_inputs']
    given = answer.get('data_inputs')
    if not isinstance(given, list) or len(given) != len(expected):
        return verdict(False, 0, None, 'invalid_format')
    if [str(x).strip() for x in given] != expected:
        return verdict(False, 0, None, 'wrong_mux_inputs')
    return verdict(True, 1.0, None, None)
