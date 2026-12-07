import unittest

from multiply import check_multiply, multiply_trace
from steptrace import validate_trace
from vectorcheck import run_vectors


class MultiplyTests(unittest.TestCase):
    def test_shared_vectors(self):
        run_vectors(self, 'multiply',
                    lambda i: multiply_trace(i['multiplicand'], i['multiplier'], i['method'], i['width']))

    def test_every_operand_pair_against_integer_multiplication(self):
        for method, widths in (('unsigned', range(2, 7)), ('booth', range(2, 7)), ('bitpair', (2, 4, 6))):
            for n in widths:
                values = range(0, 1 << n) if method == 'unsigned' else range(-(1 << (n - 1)), 1 << (n - 1))
                for a in values:
                    for b in values:
                        trace = validate_trace(multiply_trace(a, b, method, n))
                        self.assertEqual(trace['steps'][-1]['state']['product'], a * b, (method, n, a, b))

    def test_booth_needs_one_cycle_per_bit_and_bitpair_half_as_many_additions(self):
        booth = multiply_trace(5, -3, 'booth', 6)['steps']
        self.assertEqual(sum(s['explanation_key'] == 'multiply.shift' for s in booth), 6)
        pairs = multiply_trace(5, -3, 'bitpair', 6)['steps']
        self.assertEqual(sum(s['explanation_key'] == 'multiply.bitpair.partial' for s in pairs), 3)

    def test_input_validation(self):
        for call in (lambda: multiply_trace(16, 1, 'unsigned', 4), lambda: multiply_trace(-1, 1, 'unsigned', 4),
                     lambda: multiply_trace(8, 1, 'booth', 4), lambda: multiply_trace(1, 1, 'bitpair', 5),
                     lambda: multiply_trace(1, 1, 'karatsuba', 4), lambda: multiply_trace(1, 1, 'booth', 9),
                     lambda: multiply_trace(1.5, 1, 'booth', 4)):
            with self.assertRaises(ValueError):
                call()

    def test_checker(self):
        spec = {'method': 'booth', 'multiplicand': 3, 'multiplier': -2, 'width': 4}
        self.assertTrue(check_multiply(spec, -6)['correct'])
        self.assertTrue(check_multiply(spec, ' -6 ')['correct'])
        self.assertEqual(check_multiply(spec, 6)['error_category'], 'sign_error')
        self.assertEqual(check_multiply(spec, -12)['error_category'], 'shift_error')
        self.assertEqual(check_multiply(spec, -5)['error_category'], 'wrong_product')
        self.assertEqual(check_multiply(spec, 'six')['error_category'], 'invalid_format')


if __name__ == '__main__':
    unittest.main()
