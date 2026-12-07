"""Domain: register. Shift registers (SISO, SIPO, PISO, PIPO, Universal) and ring/Johnson counters (lab exp 6)."""

LEGACY_MODES = ('ring', 'johnson', 'left', 'right', 'hold')
EXTENDED_MODES = ('siso', 'sipo', 'piso', 'pipo', 'universal')


def _parse_serial_bits(serial_in, cycles: int) -> list[int]:
    if isinstance(serial_in, int) and not isinstance(serial_in, bool):
        if serial_in not in (0, 1):
            raise ValueError('serial_in integer must be 0 or 1')
        return [serial_in] * cycles
    if isinstance(serial_in, str):
        if not serial_in or any(ch not in '01' for ch in serial_in):
            raise ValueError('serial_in string must be non-empty binary')
        bits = [int(ch) for ch in serial_in]
        return [bits[i] if i < len(bits) else 0 for i in range(cycles)]
    if isinstance(serial_in, list):
        bits = []
        for item in serial_in:
            if not isinstance(item, int) or isinstance(item, bool) or item not in (0, 1):
                raise ValueError('serial_in list items must be 0 or 1')
            bits.append(item)
        return [bits[i] if i < len(bits) else 0 for i in range(cycles)]
    raise ValueError('serial_in must be 0/1, a binary string, or a list of 0/1')


def register_trace(
    value: int,
    mode: str,
    cycles: int = 8,
    direction: str = 'right',
    serial_in=0,
    operations: list | None = None,
):
    """Generate a versioned step trace for a 4-bit shift register, universal register, or counter."""
    if not isinstance(value, int) or isinstance(value, bool) or not 0 <= value < 16:
        raise ValueError('Expected a 4-bit value and 0–64 cycles')
    if not isinstance(cycles, int) or isinstance(cycles, bool) or not 0 <= cycles <= 64:
        raise ValueError('Expected a 4-bit value and 0–64 cycles')
    if mode not in LEGACY_MODES and mode not in EXTENDED_MODES:
        raise ValueError('Unknown register mode')
    if direction not in ('right', 'left'):
        raise ValueError('Unknown shift direction')

    if mode in LEGACY_MODES:
        steps = []
        for index in range(cycles + 1):
            steps.append(
                dict(
                    index=index,
                    label=f'Clock {index}',
                    state={'Q': format(value, '04b')},
                    changed=[] if index == 0 else ['Q'],
                    explanation_key=f'register.{mode}',
                )
            )
            shift_right = value >> 1
            shift_left = (value << 1) & 15
            rotate_right = shift_right | ((value & 1) << 3)
            rotate_left = shift_left | (value >> 3)

            if mode == 'ring':
                value = rotate_right if direction == 'right' else rotate_left
            elif mode == 'johnson':
                value = (
                    (shift_right | ((1 - (value & 1)) << 3))
                    if direction == 'right'
                    else (shift_left | (1 - (value >> 3)))
                )
            elif mode == 'left':
                value = shift_left
            elif mode == 'right':
                value = shift_right
        return {'version': 1, 'domain': 'register', 'steps': steps}

    # Extended shift-register modes: siso, sipo, piso, pipo, universal
    if mode == 'universal':
        ops = operations if operations is not None else [{'op': 'hold'}] * cycles
        if not isinstance(ops, list) or len(ops) == 0:
            raise ValueError('operations must be a non-empty list for universal mode')
        steps = [
            dict(
                index=0,
                label='Clock 0: Initial state',
                state={'Q': format(value, '04b'), 'op': 'init', 'S1S0': '00'},
                changed=[],
                explanation_key='register.universal.init',
            )
        ]
        for idx, step_op in enumerate(ops, start=1):
            if not isinstance(step_op, dict) or 'op' not in step_op:
                raise ValueError('Each universal operation must be a dict with "op"')
            op = step_op['op']
            prev_q = format(value, '04b')
            if op == 'hold':
                s1s0 = '00'
                label = f'Clock {idx}: Hold (S1S0=00)'
            elif op == 'right':
                s1s0 = '01'
                sin = int(step_op.get('serial_in', 0))
                if sin not in (0, 1):
                    raise ValueError('serial_in must be 0 or 1')
                value = (value >> 1) | (sin << 3)
                label = f'Clock {idx}: Shift right, serial_in={sin} (S1S0=01)'
            elif op == 'left':
                s1s0 = '10'
                sin = int(step_op.get('serial_in', 0))
                if sin not in (0, 1):
                    raise ValueError('serial_in must be 0 or 1')
                value = ((value << 1) & 15) | sin
                label = f'Clock {idx}: Shift left, serial_in={sin} (S1S0=10)'
            elif op == 'load':
                s1s0 = '11'
                load_val = step_op.get('data', 0)
                if not isinstance(load_val, int) or isinstance(load_val, bool) or not 0 <= load_val < 16:
                    raise ValueError('load data must be 0–15')
                value = load_val
                label = f'Clock {idx}: Parallel load {format(value, "04b")} (S1S0=11)'
            else:
                raise ValueError('Universal op must be hold, right, left, or load')

            new_q = format(value, '04b')
            changed = ['op', 'S1S0']
            if new_q != prev_q:
                changed.insert(0, 'Q')
            steps.append(
                dict(
                    index=idx,
                    label=label,
                    state={'Q': new_q, 'op': op, 'S1S0': s1s0},
                    changed=changed,
                    explanation_key=f'register.universal.{op}',
                )
            )
        return {'version': 1, 'domain': 'register', 'steps': steps}

    # SISO, SIPO, PISO, PIPO
    serial_bits = _parse_serial_bits(serial_in, cycles)
    serial_out = str(value & 1) if direction == 'right' else str((value >> 3) & 1)
    steps = [
        dict(
            index=0,
            label=f'Clock 0: {mode.upper()} start',
            state={'Q': format(value, '04b'), 'serial_out': serial_out},
            changed=[],
            explanation_key=f'register.{mode}',
        )
    ]
    for idx in range(1, cycles + 1):
        prev_q = format(value, '04b')
        prev_out = serial_out
        if mode == 'pipo':
            # Parallel load on clock edge (value stays parallel-latched)
            serial_out = str(value & 1) if direction == 'right' else str((value >> 3) & 1)
        elif mode == 'piso':
            # Shift out stored parallel bits, shifting 0 in
            if direction == 'right':
                serial_out = str(value & 1)
                value = value >> 1
            else:
                serial_out = str((value >> 3) & 1)
                value = (value << 1) & 15
        else:
            # SISO or SIPO: shift serial_bits[idx - 1] in
            bit_in = serial_bits[idx - 1]
            if direction == 'right':
                serial_out = str(value & 1)
                value = (value >> 1) | (bit_in << 3)
            else:
                serial_out = str((value >> 3) & 1)
                value = ((value << 1) & 15) | bit_in

        new_q = format(value, '04b')
        changed = []
        if new_q != prev_q:
            changed.append('Q')
        if serial_out != prev_out:
            changed.append('serial_out')
        steps.append(
            dict(
                index=idx,
                label=f'Clock {idx}: {mode.upper()} Q={new_q}',
                state={'Q': new_q, 'serial_out': serial_out},
                changed=changed,
                explanation_key=f'register.{mode}',
            )
        )
    return {'version': 1, 'domain': 'register', 'steps': steps}
