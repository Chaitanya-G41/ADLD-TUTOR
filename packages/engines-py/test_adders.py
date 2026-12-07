import unittest

from adders import adders_trace, check_adders
from steptrace import validate_trace
from vectorcheck import run_vectors


class AddersTests(unittest.TestCase):
    def test_shared_vectors(self):
        run_vectors(self, 'adders',
                    lambda i: adders_trace(i['A'], i['B'], i.get('cin', 0), i['adder']))

    def test_all_4bit_pairs_rca(self):
        """All 256 pairs for RCA: sum = (A+B+cin) mod 16, cout = (A+B+cin) >> 4."""
        for A in range(16):
            for B in range(16):
                for cin in (0, 1):
                    trace = validate_trace(adders_trace(A, B, cin, 'rca'))
                    last = trace['steps'][-1]['state']
                    expected_sum = (A + B + cin) % 16
                    expected_cout = (A + B + cin) >> 4
                    self.assertEqual(int(last['sum'], 2), expected_sum, f'rca sum {A}+{B}+{cin}')
                    self.assertEqual(int(last['cout']), expected_cout, f'rca cout {A}+{B}+{cin}')
                    self.assertEqual(last['gate_delay'], 9, 'RCA delay = 9')

    def test_all_4bit_pairs_cla(self):
        """All 256 pairs for CLA: should produce same results as RCA, with different delay."""
        for A in range(16):
            for B in range(16):
                for cin in (0, 1):
                    trace = validate_trace(adders_trace(A, B, cin, 'cla'))
                    last = trace['steps'][-1]['state']
                    expected_sum = (A + B + cin) % 16
                    expected_cout = (A + B + cin) >> 4
                    self.assertEqual(int(last['sum'], 2), expected_sum, f'cla sum {A}+{B}+{cin}')
                    self.assertEqual(int(last['cout']), expected_cout, f'cla cout {A}+{B}+{cin}')
                    self.assertEqual(last['gate_delay'], 4, 'CLA delay = 4')

    def test_cla_gp_values(self):
        """Test a few cases where G and P are known by hand."""
        # A=10 (1010), B=6 (0110): bits from LSB: (0,0), (1,1), (0,1), (1,0)
        # G_i = A_i AND B_i: G = [0,1,0,0]  (index = LSB first)
        # P_i = A_i XOR B_i: P = [0,0,1,1]
        trace = adders_trace(10, 6, 0, 'cla')
        gp_step = next(s for s in trace['steps'] if s['explanation_key'] == 'adders.cla.gp')
        self.assertEqual(gp_step['state']['G'], ['0', '1', '0', '0'])
        self.assertEqual(gp_step['state']['P'], ['0', '0', '1', '1'])

        # A=5 (0101), B=3 (0011): bits (1,1), (0,1), (1,0), (0,0)
        # G = [1,0,0,0], P = [0,1,1,0]
        trace2 = adders_trace(5, 3, 0, 'cla')
        gp_step2 = next(s for s in trace2['steps'] if s['explanation_key'] == 'adders.cla.gp')
        self.assertEqual(gp_step2['state']['G'], ['1', '0', '0', '0'])
        self.assertEqual(gp_step2['state']['P'], ['0', '1', '1', '0'])

    def test_compare_mode(self):
        """Compare mode shows both RCA and CLA steps, then delay comparison."""
        trace = adders_trace(5, 3, 0, 'compare')
        last = trace['steps'][-1]['state']
        # 5 + 3 = 8 (1000)
        self.assertEqual(last['sum'], '1000')
        self.assertEqual(last['cout'], '0')
        self.assertEqual(last['rca_delay'], 9)
        self.assertEqual(last['cla_delay'], 4)
        self.assertEqual(last['speedup'], '2.25x')
        # Should have both RCA bit steps and CLA GP/carry/sum steps
        rca_bit_steps = [s for s in trace['steps'] if s['explanation_key'] == 'adders.rca.bit']
        self.assertEqual(len(rca_bit_steps), 4)
        cla_gp_steps = [s for s in trace['steps'] if s['explanation_key'] == 'adders.cla.gp']
        self.assertEqual(len(cla_gp_steps), 1)

    def test_input_validation(self):
        """Test out-of-range and invalid inputs."""
        for call in (
            lambda: adders_trace(16, 1, 0, 'rca'),  # A too large
            lambda: adders_trace(-1, 1, 0, 'rca'),  # A negative
            lambda: adders_trace(1, 16, 0, 'rca'),  # B too large
            lambda: adders_trace(1, 1, 2, 'rca'),   # cin not 0 or 1
            lambda: adders_trace(1, 1, 0, 'wallace'),  # unknown adder
            lambda: adders_trace(1.5, 1, 0, 'rca'),  # float A
            lambda: adders_trace(True, 1, 0, 'rca'),  # bool A
        ):
            with self.assertRaises(ValueError):
                call()

    def test_checker(self):
        """Test check_adders for various answer types."""
        spec = {'A': 10, 'B': 6, 'cin': 0, 'adder': 'rca'}
        # Correct sum and cout
        self.assertTrue(check_adders(spec, {'sum': '0000', 'cout': '1'})['correct'])
        # Wrong sum
        result = check_adders(spec, {'sum': '0001', 'cout': '1'})
        self.assertFalse(result['correct'])
        self.assertEqual(result['error_category'], 'wrong_sum')
        # Wrong cout
        result = check_adders(spec, {'sum': '0000', 'cout': '0'})
        self.assertFalse(result['correct'])
        self.assertEqual(result['error_category'], 'wrong_carry')
        # CLA: check G and P
        spec_cla = {'A': 10, 'B': 6, 'cin': 0, 'adder': 'cla'}
        self.assertTrue(check_adders(spec_cla, {
            'sum': '0000', 'cout': '1',
            'G': ['0', '1', '0', '0'], 'P': ['0', '0', '1', '1']
        })['correct'])
        # Wrong G
        result = check_adders(spec_cla, {'G': ['1', '1', '0', '0']})
        self.assertFalse(result['correct'])
        self.assertEqual(result['error_category'], 'wrong_generate')
        # Check gate_delay
        self.assertTrue(check_adders(spec, {'gate_delay': 9})['correct'])
        result = check_adders(spec, {'gate_delay': 4})
        self.assertFalse(result['correct'])
        self.assertEqual(result['error_category'], 'wrong_delay')
        # Invalid format
        self.assertEqual(check_adders(spec, 'not a dict')['error_category'], 'invalid_format')
        self.assertEqual(check_adders(spec, {'sum': '10101'})['error_category'], 'invalid_format')


if __name__ == '__main__':
    unittest.main()
