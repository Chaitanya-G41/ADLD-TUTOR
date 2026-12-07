import unittest

from divide import check_divide, divide_trace
from steptrace import validate_trace
from vectorcheck import run_vectors


class DivideTests(unittest.TestCase):
    def test_shared_vectors(self):
        run_vectors(self, 'divide', lambda i: divide_trace(i['dividend'], i['divisor'], i['method'], i['width']))

    def test_every_operand_pair_against_divmod(self):
        for method, top in (('restoring', 7), ('nonrestoring', 6)):
            for n in range(2, top + 1):
                for a in range(0, 1 << n):
                    for b in range(1, 1 << n):
                        final = validate_trace(divide_trace(a, b, method, n))['steps'][-1]['state']
                        self.assertEqual((final['quotient'], final['remainder']), divmod(a, b), (method, n, a, b))

    def test_input_validation(self):
        for call in (lambda: divide_trace(5, 0), lambda: divide_trace(16, 1, 'restoring', 4), lambda: divide_trace(-1, 1),
                     lambda: divide_trace(1, 1, 'srt'), lambda: divide_trace(1, 1, 'restoring', 12)):
            with self.assertRaises(ValueError):
                call()

    def test_checker(self):
        spec = {'dividend': 13, 'divisor': 6, 'width': 4, 'method': 'restoring'}
        self.assertTrue(check_divide(spec, {'quotient': 2, 'remainder': 1})['correct'])
        self.assertTrue(check_divide(spec, {'quotient': '2', 'remainder': ' 1'})['correct'])
        self.assertEqual(check_divide(spec, {'quotient': 2, 'remainder': 3})['error_category'], 'remainder_wrong')
        self.assertEqual(check_divide(spec, {'quotient': 3, 'remainder': 1})['error_category'], 'quotient_wrong')
        self.assertEqual(check_divide(spec, {'quotient': 3, 'remainder': 3})['error_category'], 'both_wrong')
        self.assertEqual(check_divide(spec, {'quotient': 2})['error_category'], 'invalid_format')


if __name__ == '__main__':
    unittest.main()
