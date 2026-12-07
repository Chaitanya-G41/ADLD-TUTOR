import unittest

import engines
import intarith
from intarith import check_intarith, radix_trace, signed_arith_trace
from steptrace import validate_trace
from vectorcheck import run_vectors


def make_trace(spec):
    if spec['kind'] == 'signed_arith':
        return signed_arith_trace(spec['a'], spec['b'], spec['op'], spec['width'])
    return radix_trace(spec['value'], spec['from_base'], spec['to_base'])


def reference_digits(number, base):
    """Independent conversion used as the oracle."""
    digits = '0123456789ABCDEF'
    out = ''
    while True:
        number, r = divmod(number, base)
        out = digits[r] + out
        if number == 0:
            return out


class IntarithTests(unittest.TestCase):
    def test_shared_vectors(self):
        run_vectors(self, 'intarith', make_trace)

    def test_signed_arithmetic_against_integer_oracle(self):
        for width in range(2, 6):
            low, high = -(1 << (width - 1)), (1 << (width - 1)) - 1
            for a in range(low, high + 1):
                for b in range(low, high + 1):
                    for op in ('add', 'sub'):
                        final = validate_trace(signed_arith_trace(a, b, op, width))['steps'][-1]['state']
                        raw = a + b if op == 'add' else a - b
                        self.assertEqual(final['overflow'], not low <= raw <= high, (a, b, op, width))
                        self.assertEqual(final['sum'], format(raw & ((1 << width) - 1), f'0{width}b'), (a, b, op, width))

    def test_radix_against_independent_conversion(self):
        for base_from in (2, 8, 10, 16):
            for base_to in (2, 8, 10, 16):
                for number in (0, 1, 7, 10, 255, 256, 1000, 4095, 65535, 123456789):
                    text = reference_digits(number, base_from)
                    final = validate_trace(radix_trace(text, base_from, base_to))['steps'][-1]['state']
                    self.assertEqual(final['result'], reference_digits(number, base_to))

    def test_radix_accepts_lowercase_hex(self):
        self.assertEqual(radix_trace('ff', 16, 10)['steps'][-1]['state']['result'], '255')

    def test_bad_input_is_rejected_clearly(self):
        for call in (lambda: signed_arith_trace(8, 0, 'add', 4), lambda: signed_arith_trace(0, 0, 'mul', 4),
                     lambda: signed_arith_trace(0, 0, 'add', 1), lambda: signed_arith_trace(True, 0, 'add', 4),
                     lambda: radix_trace('12', 2, 10), lambda: radix_trace('', 10, 2), lambda: radix_trace('9', 10, 17),
                     lambda: radix_trace('9' * 30, 10, 2)):
            with self.assertRaises(ValueError):
                call()

    def test_checker_signed(self):
        spec = {'kind': 'signed_arith', 'a': 7, 'b': 1, 'op': 'add', 'width': 4}
        self.assertTrue(check_intarith(spec, {'bits': '1000', 'overflow': True})['correct'])
        self.assertEqual(check_intarith(spec, {'bits': '1000', 'overflow': False})['error_category'], 'overflow_missed')
        wrong = check_intarith(spec, {'bits': '1010', 'overflow': True})
        self.assertEqual((wrong['error_category'], wrong['first_wrong_position']), ('wrong_bits', 2))
        no_overflow = {'kind': 'signed_arith', 'a': 1, 'b': 1, 'op': 'add', 'width': 4}
        self.assertEqual(check_intarith(no_overflow, {'bits': '0010', 'overflow': True})['error_category'], 'overflow_false_alarm')
        self.assertEqual(check_intarith(spec, {'bits': '10', 'overflow': True})['error_category'], 'invalid_format')
        self.assertEqual(check_intarith(spec, {'bits': '1000'})['error_category'], 'invalid_format')

    def test_checker_radix(self):
        spec = {'kind': 'radix', 'value': '25', 'from_base': 10, 'to_base': 2}
        self.assertTrue(check_intarith(spec, '11001')['correct'])
        self.assertTrue(check_intarith(spec, '0011001')['correct'])
        self.assertEqual(check_intarith(spec, '10011')['error_category'], 'digits_reversed')
        self.assertEqual(check_intarith(spec, '11000')['error_category'], 'wrong_digits')
        self.assertEqual(check_intarith(spec, '12')['error_category'], 'invalid_format')
        with self.assertRaises(ValueError):
            check_intarith({'kind': 'other'}, '1')

    def test_legacy_signed_add_is_still_importable(self):
        self.assertIs(engines.signed_add, intarith.signed_add)
        self.assertEqual(engines.signed_add(7, 1), {'bits': '1000', 'overflow': True})


if __name__ == '__main__':
    unittest.main()
