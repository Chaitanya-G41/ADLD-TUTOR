import random
import struct
import unittest
from fractions import Fraction

from ieee754 import check_ieee754, ieee754_decode_trace, ieee754_encode_trace, normalize_bits, parse_decimal
from steptrace import validate_trace
from vectorcheck import run_vectors


def make_trace(spec):
    if spec['kind'] == 'encode':
        return ieee754_encode_trace(spec['value'])
    return ieee754_decode_trace(spec['bits'])


def struct_hex(x):
    try:
        return struct.pack('>f', x).hex().upper()
    except OverflowError:
        return '7F800000' if x > 0 else 'FF800000'


def encode_hex(text):
    return validate_trace(ieee754_encode_trace(text))['steps'][-1]['state']['hex']


class Ieee754Tests(unittest.TestCase):
    def test_shared_vectors(self):
        run_vectors(self, 'ieee754', make_trace)

    def test_decode_matches_struct_and_round_trips(self):
        rng = random.Random(2026)
        for _ in range(3000):
            word = rng.getrandbits(32)
            value = struct.unpack('>f', struct.pack('>I', word))[0]
            if value != value or value in (float('inf'), float('-inf')):
                continue
            text = validate_trace(ieee754_decode_trace(format(word, '032b')))['steps'][-1]['state']['value']
            self.assertEqual(Fraction(text), Fraction(value))
            self.assertEqual(encode_hex(text), format(word, '08X'))

    def test_encode_short_decimals_match_struct(self):
        rng = random.Random(7)
        for _ in range(3000):
            x = rng.choice([rng.uniform(-1, 1), rng.uniform(-1e6, 1e6), rng.uniform(-1e-40, 1e-40),
                            rng.uniform(-3.4e38, 3.4e38), round(rng.uniform(-1000, 1000), rng.randint(0, 6))])
            self.assertEqual(encode_hex(repr(x)), struct_hex(x), repr(x))

    def test_exact_halfway_cases_round_to_even(self):
        rng = random.Random(99)
        checked = 0
        for _ in range(1500):
            word = rng.getrandbits(31) % 0x7F7FFFFF
            low = struct.unpack('>f', struct.pack('>I', word))[0]
            high = struct.unpack('>f', struct.pack('>I', word + 1))[0]
            middle = (low + high) / 2
            text = format(__import__('decimal').Decimal(middle), 'f')
            if len(text) <= 200:
                checked += 1
                self.assertEqual(encode_hex(text), struct_hex(middle), text[:30])
        self.assertGreater(checked, 500)

    def test_range_edges(self):
        self.assertEqual(encode_hex('340282346638528859811704183484516925440'), '7F7FFFFF')
        self.assertEqual(encode_hex('1e39'), '7F800000')
        self.assertEqual(encode_hex('-1e39'), 'FF800000')
        self.assertEqual(encode_hex('1e-50'), '00000000')
        self.assertEqual(encode_hex('-1e-50'), '80000000')
        self.assertEqual(encode_hex('  +5.75e0 '), '40B80000')
        self.assertEqual(encode_hex('.5'), '3F000000')

    def test_encode_trace_explains_rounding(self):
        rounding = [s for s in ieee754_encode_trace('16777217')['steps'] if s['explanation_key'] == 'ieee754.round'][0]
        self.assertEqual(rounding['state']['rounding'], 'tie_down')

    def test_input_forms(self):
        self.assertEqual(normalize_bits('0x42ED4000'), format(0x42ED4000, '032b'))
        self.assertEqual(normalize_bits('0100 0010 1110 1101 0100 0000 0000 0000'), format(0x42ED4000, '032b'))
        for bad in ('1010', 'zz', '0x123', ''):
            with self.assertRaises(ValueError):
                normalize_bits(bad)
        for bad in ('abc', '1.2.3', '', '1e999', 'x' * 300):
            with self.assertRaises(ValueError):
                parse_decimal(bad)

    def test_checker_encode(self):
        spec = {'kind': 'encode', 'value': '-118.625'}
        self.assertTrue(check_ieee754(spec, '0xC2ED4000')['correct'])
        self.assertTrue(check_ieee754(spec, '11000010111011010100000000000000')['correct'])
        self.assertEqual(check_ieee754(spec, '42ED4000')['error_category'], 'sign_wrong')
        self.assertEqual(check_ieee754(spec, 'C2ED4001')['error_category'], 'rounding_error')
        self.assertEqual(check_ieee754(spec, 'C2ED5000')['error_category'], 'mantissa_wrong')
        self.assertEqual(check_ieee754(spec, '82ED4000')['error_category'], 'bias_error')
        self.assertEqual(check_ieee754(spec, 'C3ED4000')['error_category'], 'exponent_wrong')
        self.assertEqual(check_ieee754(spec, 'hello')['error_category'], 'invalid_format')

    def test_checker_decode(self):
        spec = {'kind': 'decode', 'bits': 'C2ED4000'}
        self.assertTrue(check_ieee754(spec, '-118.625')['correct'])
        self.assertTrue(check_ieee754(spec, '-118.6250')['correct'])
        self.assertFalse(check_ieee754(spec, '118.625')['correct'])
        self.assertEqual(check_ieee754(spec, 'abc')['error_category'], 'invalid_format')
        self.assertTrue(check_ieee754({'kind': 'decode', 'bits': '7F800000'}, 'inf')['correct'])
        self.assertTrue(check_ieee754({'kind': 'decode', 'bits': '7FC00000'}, 'NaN')['correct'])
        with self.assertRaises(ValueError):
            check_ieee754({'kind': 'x'}, '1')


if __name__ == '__main__':
    unittest.main()
