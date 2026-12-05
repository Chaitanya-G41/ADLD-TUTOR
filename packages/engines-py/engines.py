"""Deterministic, JSON-serializable teaching engines."""
def register_trace(value: int, mode: str, cycles: int = 8, direction: str = 'right'):
    if not 0 <= value < 16 or not 0 <= cycles <= 64:
        raise ValueError('Expected a 4-bit value and 0–64 cycles')
    if mode not in ('ring', 'johnson', 'left', 'right', 'hold') or direction not in ('right', 'left'):
        raise ValueError('Unknown register mode')
    steps = []
    for index in range(cycles + 1):
        steps.append(dict(index=index, label=f'Clock {index}', state={'Q': format(value, '04b')}, changed=[] if index == 0 else ['Q'], explanation_key=f'register.{mode}'))
        right, left = value >> 1, ((value << 1) | (value >> 3)) & 15
        value = ((right | ((value & 1) << 3)) if direction == 'right' else left) if mode == 'ring' else ((right | ((1 - (value & 1)) << 3)) if direction == 'right' else ((value << 1) | (1 - (value >> 3))) & 15) if mode == 'johnson' else {'left': left, 'right': right, 'hold': value}[mode]
    return {'version': 1, 'steps': steps}

def signed_add(a: int, b: int, width: int = 4):
    if not 2 <= width <= 32:
        raise ValueError('Width must be 2–32')
    limit = 1 << (width - 1)
    if not -limit <= a < limit or not -limit <= b < limit:
        raise ValueError('Operand outside signed range')
    raw = a + b
    return {'bits': format(raw & ((1 << width) - 1), f'0{width}b'), 'overflow': not -limit <= raw < limit}
