"""Domain: ieee754. IEEE 754 single precision: decimal to bits and bits to decimal.

Everything is exact integer arithmetic (no floating point), so Python and TypeScript agree to the bit.
Rounding is round-to-nearest, ties to even. Values too large become infinity; values too small become
subnormal or zero.

explanation_keys emitted:
  ieee754.input             the value or bit pattern given
  ieee754.sign              sign bit
  ieee754.normalise         write the magnitude as 1.fraction times 2^exponent
  ieee754.round             keep 24 significant bits, rounding to nearest even
  ieee754.bias              add the bias 127 to the exponent
  ieee754.subnormal         exponent below -126: fixed exponent, no hidden 1
  ieee754.zero              zero has an all-zero exponent and mantissa
  ieee754.special           infinity and NaN use an all-ones exponent
  ieee754.assemble          sign, exponent and mantissa joined into 32 bits
  ieee754.split             decode: cut the 32 bits into three fields
  ieee754.classify          decode: zero, subnormal, normal, infinity or NaN
  ieee754.unbias            decode: subtract the bias 127
  ieee754.hidden_bit        decode: put the hidden 1 (or 0 for subnormals) in front of the mantissa
  ieee754.value             decode: the exact value

error_category values from check_ieee754 (encode): sign_wrong, bias_error, exponent_wrong,
  rounding_error, mantissa_wrong, invalid_format. Decode: value_wrong, invalid_format.
"""
import re

from grading import verdict

QNAN = '01111111110000000000000000000000'
_NUMBER = re.compile(r'^([+-]?)(\d+\.?\d*|\.\d+)(?:[eE]([+-]?\d+))?$')


def parse_decimal(text):
    """Return (sign, numerator, denominator) for a decimal string, or the words inf / nan."""
    cleaned = str(text).strip().lower()
    if len(cleaned) > 200:
        raise ValueError('Value is too long')
    if cleaned in ('inf', '+inf', 'infinity', '+infinity'):
        return 0, 'inf', 1
    if cleaned in ('-inf', '-infinity'):
        return 1, 'inf', 1
    if cleaned in ('nan', '+nan', '-nan'):
        return 0, 'nan', 1
    match = _NUMBER.match(cleaned)
    if not match:
        raise ValueError(f'"{text}" is not a decimal number')
    sign, mantissa, exponent = match.groups()
    whole, _, fraction = mantissa.partition('.')
    exp10 = int(exponent or 0)
    if abs(exp10) > 400:
        raise ValueError('Exponent is out of range')
    numerator, denominator = int(whole + fraction), 10 ** len(fraction)
    if exp10 >= 0:
        numerator *= 10 ** exp10
    else:
        denominator *= 10 ** -exp10
    return (1 if sign == '-' else 0), numerator, denominator


def _round_half_even(numerator, denominator):
    quotient, remainder = divmod(numerator, denominator)
    twice = 2 * remainder
    if twice < denominator:
        return quotient, 'exact' if remainder == 0 else 'down'
    if twice > denominator:
        return quotient + 1, 'up'
    return (quotient, 'tie_down') if quotient % 2 == 0 else (quotient + 1, 'tie_up')


def _binary_exponent(numerator, denominator):
    """Largest E with 2**E <= numerator/denominator."""
    e = numerator.bit_length() - denominator.bit_length()
    left, right = (numerator << -e, denominator) if e < 0 else (numerator, denominator << e)
    return e - 1 if left < right else e


def ieee754_encode_trace(value: str):
    sign, num, den = parse_decimal(value)
    state = dict(input=str(value).strip(), sign=None, exponent=None, significand=None, rounding=None,
                 biased_exponent=None, mantissa=None, bits=None, hex=None)
    steps = []

    def add(label, key, changed, note=None):
        step = dict(index=len(steps), label=label, state=dict(state), changed=list(changed), explanation_key=key)
        if note:
            step['note'] = note
        steps.append(step)

    def assemble(exp_field, mantissa):
        state['biased_exponent'], state['mantissa'] = exp_field, format(mantissa, '023b')
        state['bits'] = f'{sign}{exp_field:08b}{mantissa:023b}'
        state['hex'] = format(int(state['bits'], 2), '08X')

    add(f'Value to encode: {state["input"]}', 'ieee754.input', [])
    if num == 'nan':
        state['sign'] = 0
        add('NaN is not negative or positive; the sign bit is 0', 'ieee754.sign', ['sign'])
        state['biased_exponent'], state['mantissa'], state['bits'] = 255, QNAN[9:], QNAN
        state['hex'] = format(int(QNAN, 2), '08X')
        add('NaN: exponent all ones and a non-zero mantissa', 'ieee754.special', ['biased_exponent', 'mantissa', 'bits', 'hex'])
        return {'version': 1, 'domain': 'ieee754', 'steps': steps}
    state['sign'] = sign
    add(f'Sign bit = {sign} ({"negative" if sign else "positive"})', 'ieee754.sign', ['sign'])
    if num == 'inf':
        assemble(255, 0)
        add('Infinity: exponent all ones and mantissa all zeros', 'ieee754.special', ['biased_exponent', 'mantissa', 'bits', 'hex'])
        return {'version': 1, 'domain': 'ieee754', 'steps': steps}
    if num == 0:
        assemble(0, 0)
        add('Zero: exponent and mantissa are all zeros', 'ieee754.zero', ['biased_exponent', 'mantissa', 'bits', 'hex'])
        return {'version': 1, 'domain': 'ieee754', 'steps': steps}

    e = _binary_exponent(num, den)
    if e >= -126:
        state['exponent'] = e
        add(f'Normalise: the magnitude is 1.fraction \u00d7 2^{e}', 'ieee754.normalise', ['exponent'])
        shift = 23 - e
        q, how = _round_half_even(num << shift, den) if shift >= 0 else _round_half_even(num, den << -shift)
        if q == 1 << 24:
            q, e = 1 << 23, e + 1
            state['exponent'] = e
        state['significand'], state['rounding'] = '1.' + format(q - (1 << 23), '023b'), how
        add(f'Round to 24 significant bits ({how.replace("_", " ")})', 'ieee754.round', ['significand', 'rounding', 'exponent'])
        if e > 127:
            assemble(255, 0)
            add('The exponent is too large for single precision, so the result is infinity', 'ieee754.special',
                ['biased_exponent', 'mantissa', 'bits', 'hex'])
            return {'version': 1, 'domain': 'ieee754', 'steps': steps}
        state['biased_exponent'] = e + 127
        add(f'Add the bias: {e} + 127 = {e + 127}', 'ieee754.bias', ['biased_exponent'])
        assemble(e + 127, q - (1 << 23))
        add('Join sign, exponent and mantissa', 'ieee754.assemble', ['mantissa', 'bits', 'hex'])
    else:
        state['exponent'] = -126
        q, how = _round_half_even(num << 149, den)
        state['significand'], state['rounding'] = '0.' + format(q, '023b') if q < (1 << 23) else '1.' + '0' * 23, how
        add(f'Below 2^-126, so the exponent field is 0 and the mantissa has no hidden 1 ({how.replace("_", " ")})',
            'ieee754.subnormal', ['exponent', 'significand', 'rounding'])
        assemble(q >> 23, q & ((1 << 23) - 1))
        add('Join sign, exponent and mantissa', 'ieee754.assemble', ['biased_exponent', 'mantissa', 'bits', 'hex'])
    return {'version': 1, 'domain': 'ieee754', 'steps': steps}


def normalize_bits(text):
    """Accept 32 binary digits or 8 hex digits (optional 0x) and return the 32-bit string."""
    cleaned = re.sub(r'[\s_]+', '', str(text)).lower()
    if cleaned.startswith('0x'):
        cleaned = cleaned[2:]
        if not re.fullmatch(r'[0-9a-f]{8}', cleaned):
            raise ValueError('Expected 8 hex digits')
        return format(int(cleaned, 16), '032b')
    if re.fullmatch(r'[01]{32}', cleaned):
        return cleaned
    if re.fullmatch(r'[0-9a-f]{8}', cleaned):
        return format(int(cleaned, 16), '032b')
    raise ValueError('Expected 32 binary digits or 8 hex digits')


def exact_decimal(sign, mantissa_int, exp2):
    """Exact decimal text for (-1)^sign * mantissa_int * 2^exp2."""
    if mantissa_int == 0:
        return '-0' if sign else '0'
    if exp2 >= 0:
        text = str(mantissa_int << exp2)
    else:
        k = -exp2
        digits = str(mantissa_int * 5 ** k).zfill(k + 1)
        whole, frac = digits[:-k], digits[-k:].rstrip('0')
        text = whole + ('.' + frac if frac else '')
    return ('-' if sign else '') + text


def ieee754_decode_trace(bits: str):
    word = normalize_bits(bits)
    sign, exp_bits, man_bits = int(word[0]), word[1:9], word[9:]
    exp_field, man = int(exp_bits, 2), int(man_bits, 2)
    state = dict(bits=word, sign=None, exponent_bits=None, mantissa_bits=None, category=None,
                 exponent=None, significand=None, value=None)
    steps = []

    def add(label, key, changed):
        steps.append(dict(index=len(steps), label=label, state=dict(state), changed=list(changed), explanation_key=key))

    add(f'Bit pattern: {word}', 'ieee754.input', [])
    state['sign'], state['exponent_bits'], state['mantissa_bits'] = sign, exp_bits, man_bits
    add(f'Split into sign {sign}, exponent {exp_bits}, mantissa {man_bits}', 'ieee754.split',
        ['sign', 'exponent_bits', 'mantissa_bits'])
    if exp_field == 255:
        category = 'infinity' if man == 0 else 'nan'
    elif exp_field == 0:
        category = 'zero' if man == 0 else 'subnormal'
    else:
        category = 'normal'
    state['category'] = category
    add(f'This is {"a " if category != "infinity" else ""}{category}', 'ieee754.classify', ['category'])
    if category == 'nan':
        state['value'] = 'NaN'
        add('Not a number', 'ieee754.value', ['value'])
    elif category == 'infinity':
        state['value'] = '-Infinity' if sign else 'Infinity'
        add(f'Value is {state["value"]}', 'ieee754.value', ['value'])
    elif category == 'zero':
        state['value'] = exact_decimal(sign, 0, 0)
        add(f'Value is {state["value"]}', 'ieee754.value', ['value'])
    else:
        e = exp_field - 127 if category == 'normal' else -126
        state['exponent'] = e
        add(f'Exponent: {exp_field} - 127 = {e}' if category == 'normal' else 'Subnormal: the exponent is fixed at -126',
            'ieee754.unbias', ['exponent'])
        lead = 1 if category == 'normal' else 0
        state['significand'] = f'{lead}.{man_bits}'
        add(f'Significand: {lead}.{man_bits}', 'ieee754.hidden_bit', ['significand'])
        state['value'] = exact_decimal(sign, (lead << 23) | man, e - 23)
        add(f'Value = significand \u00d7 2^{e} = {state["value"]}', 'ieee754.value', ['value'])
    return {'version': 1, 'domain': 'ieee754', 'steps': steps}


def check_ieee754(spec, answer):
    """spec: {kind:'encode', value} with answer = 32 bits or 8 hex digits;
    or {kind:'decode', bits} with answer = the decimal value as text."""
    kind = spec.get('kind')
    if kind == 'encode':
        expected = ieee754_encode_trace(spec['value'])['steps'][-1]['state']['bits']
        try:
            given = normalize_bits(answer)
        except ValueError:
            return verdict(False, 0, None, 'invalid_format')
        if given == expected:
            return verdict(True, 1.0, None, None)
        first = next(i for i in range(32) if given[i] != expected[i])
        fields = [(given[0], expected[0]), (given[1:9], expected[1:9]), (given[9:], expected[9:])]
        partial = sum(g == e for g, e in fields) / 3
        if given[0] != expected[0]:
            category = 'sign_wrong'
        elif given[1:9] != expected[1:9]:
            diff = int(given[1:9], 2) - int(expected[1:9], 2)
            category = 'bias_error' if abs(diff) in (126, 127, 128) else 'exponent_wrong'
        else:
            category = 'rounding_error' if abs(int(given[9:], 2) - int(expected[9:], 2)) == 1 else 'mantissa_wrong'
        return verdict(False, partial, first, category)
    if kind == 'decode':
        expected = ieee754_decode_trace(spec['bits'])['steps'][-1]['state']['value']
        text = str(answer).strip()
        try:
            same = _same_value(expected, text)
        except ValueError:
            return verdict(False, 0, None, 'invalid_format')
        return verdict(same, float(same), None, 'value_wrong')
    raise ValueError("spec.kind must be 'encode' or 'decode'")


def _same_value(expected, text):
    words = {'nan': 'NaN', 'inf': 'Infinity', '+inf': 'Infinity', 'infinity': 'Infinity', '-inf': '-Infinity', '-infinity': '-Infinity'}
    if expected in ('NaN', 'Infinity', '-Infinity'):
        return words.get(text.lower()) == expected
    sign_e, num_e, den_e = parse_decimal(expected)
    sign_a, num_a, den_a = parse_decimal(text)
    if isinstance(num_a, str):
        return False
    return num_e * den_a == num_a * den_e and (num_e == 0 and num_a == 0 or sign_e == sign_a)
