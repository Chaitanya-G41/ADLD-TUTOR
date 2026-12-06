"""Legacy home of the first engines. New domains get their own module (docs/engine-contract.md)."""
from register import register_trace  # noqa: F401  (kept so existing imports keep working)


def signed_add(a: int, b: int, width: int = 4):
    if not 2 <= width <= 32:
        raise ValueError('Width must be 2–32')
    limit = 1 << (width - 1)
    if not -limit <= a < limit or not -limit <= b < limit:
        raise ValueError('Operand outside signed range')
    raw = a + b
    return {'bits': format(raw & ((1 << width) - 1), f'0{width}b'), 'overflow': not -limit <= raw < limit}
