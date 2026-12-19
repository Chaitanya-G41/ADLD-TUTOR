"""Pure deterministic checkers. Answer specifications stay on the server."""
import re
from decimal import Decimal, InvalidOperation


def grade(kind, expected, answer):
    if kind not in {'binary', 'hex', 'numeric', 'choice', 'trace'}:
        raise ValueError('Unsupported answer type')
    if kind == 'trace':
        if not isinstance(expected, list) or not isinstance(answer, list):
            return verdict(False, 0, 0, 'invalid_format')
        matched = sum(a == b for a, b in zip(expected, answer))
        wrong = next((i for i in range(max(len(expected), len(answer)))
                      if i >= len(expected) or i >= len(answer) or expected[i] != answer[i]), None)
        return verdict(wrong is None, matched / max(len(expected), len(answer), 1), wrong, 'trace_mismatch')
    try:
        left, right = normalize(kind, expected), normalize(kind, answer)
    except (ValueError, InvalidOperation, TypeError):
        return verdict(False, 0, None, 'invalid_format')
    return verdict(left == right, float(left == right), None, 'value_mismatch')


def normalize(kind, value):
    if isinstance(value, (dict, list, bool)) or value is None:
        raise ValueError('Expected scalar')
    text = str(value).strip()
    if kind in {'binary', 'hex'}:
        text = re.sub(r'\s+', '', text).lower()
        prefix, pattern, base = ('0b', '[01]+', 2) if kind == 'binary' else ('0x', '[0-9a-f]+', 16)
        if text.startswith(prefix):
            text = text[2:]
        if not re.fullmatch(pattern, text):
            raise ValueError('Invalid digits')
        return int(text, base)
    if kind == 'numeric':
        number = Decimal(text)
        if not number.is_finite():
            raise ValueError('Expected finite number')
        return number
    return text.casefold() if kind == "choice" and text.casefold() in {"true", "false"} else text


def verdict(correct, partial_credit, first_wrong_position, category):
    return dict(correct=correct, partial_credit=partial_credit,
                first_wrong_position=first_wrong_position,
                error_category=None if correct else category)
