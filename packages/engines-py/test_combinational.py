import unittest

from combinational import combinational_trace, check_combinational
from steptrace import validate_trace
from vectorcheck import run_vectors


class CombinationalTests(unittest.TestCase):

    def test_shared_vectors(self):
        run_vectors(self, 'combinational',
                    lambda i: combinational_trace(i['circuit'], i['inputs']))

    # ------------------------------------------------------------------
    # Comparators
    # ------------------------------------------------------------------

    def test_comparator_all_4bit_pairs(self):
        """All 256 pairs of 4-bit inputs: EQ/GT/LT must match integer comparison."""
        for a_int in range(16):
            for b_int in range(16):
                a_bits = format(a_int, '04b')
                b_bits = format(b_int, '04b')
                trace = validate_trace(combinational_trace('comparator_4', {'A': a_bits, 'B': b_bits}))
                final = trace['steps'][-1]['state']
                expected_eq = '1' if a_int == b_int else '0'
                expected_gt = '1' if a_int > b_int else '0'
                expected_lt = '1' if a_int < b_int else '0'
                self.assertEqual(final['EQ'], expected_eq, (a_bits, b_bits))
                self.assertEqual(final['GT'], expected_gt, (a_bits, b_bits))
                self.assertEqual(final['LT'], expected_lt, (a_bits, b_bits))

    def test_comparator_step_count(self):
        # 1 setup + n bit steps + 1 result
        for circuit, n in (('comparator_1', 1), ('comparator_2', 2), ('comparator_4', 4)):
            trace = validate_trace(combinational_trace(circuit, {'A': '0' * n, 'B': '0' * n}))
            self.assertEqual(len(trace['steps']), n + 2)

    def test_comparator_step0_no_changes(self):
        trace = validate_trace(combinational_trace('comparator_4', {'A': '1010', 'B': '0110'}))
        self.assertEqual(trace['steps'][0]['changed'], [])

    def test_comparator_first_mismatch_wins(self):
        # A=1001, B=1010 → first differ at bit 1 (A=0, B=1) so A<B
        trace = validate_trace(combinational_trace('comparator_4', {'A': '1001', 'B': '1010'}))
        final = trace['steps'][-1]['state']
        self.assertEqual(final['LT'], '1')
        self.assertEqual(final['GT'], '0')
        self.assertEqual(final['EQ'], '0')

    def test_comparator_1bit(self):
        t = validate_trace(combinational_trace('comparator_1', {'A': '1', 'B': '0'}))
        self.assertEqual(t['steps'][-1]['state']['GT'], '1')

    # ------------------------------------------------------------------
    # Decoders
    # ------------------------------------------------------------------

    def test_decoder_all_addresses_2_4(self):
        for addr_int in range(4):
            addr = format(addr_int, '02b')
            trace = validate_trace(combinational_trace('decoder_2_4', {'address': addr}))
            final = trace['steps'][-1]['state']
            outputs = final['outputs']
            self.assertEqual(len(outputs), 4)
            self.assertEqual(outputs.count('1'), 1)
            # Bit position from right = addr_int
            self.assertEqual(outputs[3 - addr_int], '1', f'addr={addr}')

    def test_decoder_all_addresses_3_8(self):
        for addr_int in range(8):
            addr = format(addr_int, '03b')
            trace = validate_trace(combinational_trace('decoder_3_8', {'address': addr}))
            final = trace['steps'][-1]['state']
            outputs = final['outputs']
            self.assertEqual(len(outputs), 8)
            self.assertEqual(outputs.count('1'), 1)
            self.assertEqual(outputs[7 - addr_int], '1', f'addr={addr}')

    def test_decoder_step0_no_changes(self):
        trace = validate_trace(combinational_trace('decoder_2_4', {'address': '10'}))
        self.assertEqual(trace['steps'][0]['changed'], [])

    # ------------------------------------------------------------------
    # Priority encoders
    # ------------------------------------------------------------------

    def test_encoder_all_inputs_4_2(self):
        for inp_int in range(16):
            inp = format(inp_int, '04b')
            trace = validate_trace(combinational_trace('encoder_4_2', {'inputs': inp}))
            final = trace['steps'][-1]['state']
            if inp_int == 0:
                self.assertEqual(final['valid'], '0')
            else:
                self.assertEqual(final['valid'], '1')
                # Highest set bit in inp_int
                highest = inp_int.bit_length() - 1
                self.assertEqual(final['encoded'], format(highest, '02b'), f'inp={inp}')

    def test_encoder_all_inputs_8_3(self):
        for inp_int in range(256):
            inp = format(inp_int, '08b')
            trace = validate_trace(combinational_trace('encoder_8_3', {'inputs': inp}))
            final = trace['steps'][-1]['state']
            if inp_int == 0:
                self.assertEqual(final['valid'], '0')
            else:
                self.assertEqual(final['valid'], '1')
                highest = inp_int.bit_length() - 1
                self.assertEqual(final['encoded'], format(highest, '03b'), f'inp={inp}')

    def test_encoder_step0_no_changes(self):
        trace = validate_trace(combinational_trace('encoder_4_2', {'inputs': '0101'}))
        self.assertEqual(trace['steps'][0]['changed'], [])

    # ------------------------------------------------------------------
    # MUX function generator
    # ------------------------------------------------------------------

    def test_mux_function_generator(self):
        """For several functions, verify data_inputs implement the function correctly."""
        test_cases = [
            [0, 1, 3, 5, 6],
            [],
            list(range(16)),
            [0, 2, 4, 6, 8, 10, 12, 14],  # f = D'
            [1, 3, 5, 7, 9, 11, 13, 15],  # f = D
            [4, 5, 6, 7, 8, 9, 10, 11],
        ]
        for minterms in test_cases:
            trace = validate_trace(combinational_trace('mux_function', {'minterms': minterms, 'variables': 4}))
            final = trace['steps'][-1]['state']
            data_inputs = final['data_inputs']
            self.assertEqual(len(data_inputs), 8)
            # Verify: for each minterm m (0..15), look up sel=m//2, D=m%2
            # then check if the data_input at sel gives the right function value.
            minterms_set = set(minterms)
            for m in range(16):
                sel = m // 2
                d = m % 2
                di = data_inputs[sel]
                if di == '0':
                    expected_f = 0
                elif di == '1':
                    expected_f = 1
                elif di == 'D':
                    expected_f = d
                elif di == "D'":
                    expected_f = 1 - d
                else:
                    self.fail(f'Unexpected data_input {di!r} for minterms={minterms}')
                actual_f = 1 if m in minterms_set else 0
                self.assertEqual(expected_f, actual_f,
                                 f'minterms={minterms}, m={m}, sel={sel}, D={d}, di={di}')

    def test_mux_step_count(self):
        # 1 setup + 8 select steps + 1 result = 10
        trace = validate_trace(combinational_trace('mux_function', {'minterms': [0, 1, 3], 'variables': 4}))
        self.assertEqual(len(trace['steps']), 10)

    def test_mux_step0_no_changes(self):
        trace = validate_trace(combinational_trace('mux_function', {'minterms': [0, 1], 'variables': 4}))
        self.assertEqual(trace['steps'][0]['changed'], [])

    # ------------------------------------------------------------------
    # Input validation
    # ------------------------------------------------------------------

    def test_input_validation(self):
        bad_calls = [
            lambda: combinational_trace('comparator_4', {'A': '10', 'B': '0110'}),
            lambda: combinational_trace('comparator_4', {'A': '10x0', 'B': '0110'}),
            lambda: combinational_trace('decoder_2_4', {'address': '100'}),
            lambda: combinational_trace('encoder_4_2', {'inputs': '01010'}),
            lambda: combinational_trace('mux_function', {'minterms': [0, 16], 'variables': 4}),
            lambda: combinational_trace('mux_function', {'minterms': [0, 1], 'variables': 3}),
            lambda: combinational_trace('magic_circuit', {'A': '1'}),
        ]
        for call in bad_calls:
            with self.assertRaises(ValueError):
                call()

    # ------------------------------------------------------------------
    # Checker
    # ------------------------------------------------------------------

    def test_checker_comparator(self):
        spec = {'circuit': 'comparator_4', 'inputs': {'A': '1010', 'B': '0110'}}
        self.assertTrue(check_combinational(spec, {'EQ': '0', 'GT': '1', 'LT': '0'})['correct'])
        self.assertFalse(check_combinational(spec, {'EQ': '1', 'GT': '0', 'LT': '0'})['correct'])
        # Missing required key should be invalid_format
        self.assertEqual(check_combinational(spec, {'EQ': '0', 'GT': '1'})['error_category'], 'invalid_format')
        self.assertEqual(check_combinational(spec, {'EQ': '0', 'GT': '0', 'LT': '1'})['error_category'], 'wrong_output')

    def test_checker_decoder(self):
        # address '10' = decimal 2 → output line 2 → bit 2 from LSB → '0100'
        spec = {'circuit': 'decoder_2_4', 'inputs': {'address': '10'}}
        self.assertTrue(check_combinational(spec, {'outputs': '0100'})['correct'])
        self.assertEqual(check_combinational(spec, {'outputs': '0010'})['error_category'], 'wrong_output')
        self.assertEqual(check_combinational(spec, {})['error_category'], 'invalid_format')

    def test_checker_encoder(self):
        spec = {'circuit': 'encoder_4_2', 'inputs': {'inputs': '0101'}}
        self.assertTrue(check_combinational(spec, {'encoded': '10', 'valid': '1'})['correct'])
        self.assertEqual(check_combinational(spec, {'encoded': '00', 'valid': '1'})['error_category'], 'wrong_priority')
        self.assertEqual(check_combinational(spec, {'encoded': '10'})['error_category'], 'invalid_format')

    def test_checker_mux(self):
        spec = {'circuit': 'mux_function', 'inputs': {'minterms': [0, 1, 3, 5, 6], 'variables': 4}}
        trace = combinational_trace('mux_function', spec['inputs'])
        correct_di = trace['steps'][-1]['state']['data_inputs']
        self.assertTrue(check_combinational(spec, {'data_inputs': correct_di})['correct'])
        wrong_di = list(correct_di)
        wrong_di[0] = '1' if wrong_di[0] == '0' else '0'
        self.assertEqual(check_combinational(spec, {'data_inputs': wrong_di})['error_category'], 'wrong_mux_inputs')
        self.assertEqual(check_combinational(spec, {'data_inputs': correct_di[:4]})['error_category'], 'invalid_format')
        self.assertEqual(check_combinational(spec, 'bad')['error_category'], 'invalid_format')


if __name__ == '__main__':
    unittest.main()
