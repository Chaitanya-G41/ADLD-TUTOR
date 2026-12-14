"""Tests for the ics domain."""
import unittest

from ics import ics_trace, check_ics
from steptrace import validate_trace
from vectorcheck import run_vectors


class IcsVectorTests(unittest.TestCase):
    def test_shared_vectors(self):
        def make_trace(inp):
            return ics_trace(inp['chip_id'],
                             {int(k): v for k, v in inp['pin_inputs'].items()},
                             inp.get('powered', True))
        run_vectors(self, 'ics', make_trace)


class IcsTraceStructureTests(unittest.TestCase):
    def _trace(self, chip_id, pin_inputs, powered=True):
        t = ics_trace(chip_id, pin_inputs, powered)
        validate_trace(t)
        return t

    def _out(self, chip_id, pin_inputs):
        return self._trace(chip_id, pin_inputs)['steps'][1]['state']['outputs']

    # --- 7400 NAND (exhaustive for gate 1) ---
    def test_7400_nand_tt(self):
        for a, b, exp in [(0, 0, '1'), (0, 1, '1'), (1, 0, '1'), (1, 1, '0')]:
            with self.subTest(a=a, b=b):
                self.assertEqual(self._out('7400', {1: a, 2: b})['3'], exp)

    def test_7400_all_four_gates(self):
        outs = self._out('7400', {1: 1, 2: 1, 4: 0, 5: 1, 9: 1, 10: 1, 12: 1, 13: 1})
        self.assertEqual(outs['3'],  '0')   # 1 NAND 1 = 0
        self.assertEqual(outs['6'],  '1')   # 0 NAND 1 = 1
        self.assertEqual(outs['8'],  '0')   # 1 NAND 1 = 0
        self.assertEqual(outs['11'], '0')   # 1 NAND 1 = 0

    # --- 7402 NOR ---
    def test_7402_nor_tt(self):
        for a, b, exp in [(0, 0, '1'), (0, 1, '0'), (1, 0, '0'), (1, 1, '0')]:
            with self.subTest(a=a, b=b):
                self.assertEqual(self._out('7402', {2: a, 3: b})['1'], exp)

    # --- 7404 Inverter ---
    def test_7404_inverter(self):
        self.assertEqual(self._out('7404', {1: 0})['2'], '1')
        self.assertEqual(self._out('7404', {1: 1})['2'], '0')

    # --- 7408 AND ---
    def test_7408_and_tt(self):
        for a, b, exp in [(0, 0, '0'), (0, 1, '0'), (1, 0, '0'), (1, 1, '1')]:
            with self.subTest(a=a, b=b):
                self.assertEqual(self._out('7408', {1: a, 2: b})['3'], exp)

    # --- 7410 Triple 3-input NAND ---
    def test_7410_nand3(self):
        self.assertEqual(self._out('7410', {1: 1, 2: 1, 12: 1})['13'], '0')
        self.assertEqual(self._out('7410', {1: 1, 2: 1, 12: 0})['13'], '1')

    # --- 7411 Triple 3-input AND ---
    def test_7411_and3(self):
        self.assertEqual(self._out('7411', {1: 1, 2: 1, 12: 1})['13'], '1')
        self.assertEqual(self._out('7411', {1: 1, 2: 0, 12: 1})['13'], '0')

    # --- 7420 Dual 4-input NAND ---
    def test_7420_nand4(self):
        self.assertEqual(self._out('7420', {1: 1, 2: 1, 4: 1, 5: 1})['6'], '0')
        self.assertEqual(self._out('7420', {1: 1, 2: 1, 4: 1, 5: 0})['6'], '1')

    # --- 7421 Dual 4-input AND ---
    def test_7421_and4(self):
        self.assertEqual(self._out('7421', {1: 1, 2: 1, 4: 1, 5: 1})['6'], '1')
        self.assertEqual(self._out('7421', {1: 0, 2: 1, 4: 1, 5: 1})['6'], '0')

    # --- 7432 OR ---
    def test_7432_or_tt(self):
        for a, b, exp in [(0, 0, '0'), (0, 1, '1'), (1, 0, '1'), (1, 1, '1')]:
            with self.subTest(a=a, b=b):
                self.assertEqual(self._out('7432', {1: a, 2: b})['3'], exp)

    # --- 7486 XOR ---
    def test_7486_xor_tt(self):
        for a, b, exp in [(0, 0, '0'), (0, 1, '1'), (1, 0, '1'), (1, 1, '0')]:
            with self.subTest(a=a, b=b):
                self.assertEqual(self._out('7486', {1: a, 2: b})['3'], exp)

    # --- 7483 Adder ---
    def test_7483_add_3_plus_5(self):
        # A=3 (0011): A1=1,A2=1,A3=0,A4=0; B=5 (0101): B1=1,B2=0,B3=1,B4=0
        # Sum = 8 (1000): S1=0,S2=0,S3=0,S4=1; C4=0
        outs = self._out('7483', {12: 1, 8: 1, 4: 0, 2: 0,
                                   11: 1, 7: 0, 5: 1, 1: 0,
                                   14: 0})
        self.assertEqual(outs['13'], '0')   # S1
        self.assertEqual(outs['10'], '0')   # S2
        self.assertEqual(outs['3'],  '0')   # S3
        self.assertEqual(outs['16'], '1')   # S4
        self.assertEqual(outs['15'], '0')   # C4

    def test_7483_add_9_plus_7_carry(self):
        outs = self._out('7483', {12: 1, 8: 0, 4: 0, 2: 1,
                                   11: 1, 7: 1, 5: 1, 1: 0, 14: 0})
        self.assertEqual(outs['15'], '1')  # carry out

    def test_7483_property_all_sums(self):
        """Oracle: for all 4-bit A and B with C0=0, sum = A+B."""
        for a in range(16):
            for b in range(16):
                a1 = (a >> 0) & 1; a2 = (a >> 1) & 1
                a3 = (a >> 2) & 1; a4 = (a >> 3) & 1
                b1 = (b >> 0) & 1; b2 = (b >> 1) & 1
                b3 = (b >> 2) & 1; b4 = (b >> 3) & 1
                outs = self._out('7483', {12: a1, 8: a2, 4: a3, 2: a4,
                                          11: b1, 7: b2, 5: b3, 1: b4,
                                          14: 0})
                s = (int(outs['13'])
                     | (int(outs['10']) << 1)
                     | (int(outs['3'])  << 2)
                     | (int(outs['16']) << 3))
                c4    = int(outs['15'])
                total = s | (c4 << 4)
                self.assertEqual(total, a + b, f'7483: {a}+{b}')

    # --- 74153 Mux ---
    def test_74153_all_selects(self):
        data = [0, 1, 0, 1]
        base = {1: 0, 6: data[0], 5: data[1], 4: data[2], 3: data[3]}
        for sel in range(4):
            a = sel & 1; b = (sel >> 1) & 1
            with self.subTest(sel=sel):
                p = dict(base); p[14] = a; p[2] = b
                self.assertEqual(self._out('74153', p)['7'], str(data[sel]))

    def test_74153_strobe_disables(self):
        # ~G=1 → output forced to 0
        self.assertEqual(
            self._out('74153', {14: 0, 2: 0, 1: 1, 6: 1, 5: 1, 4: 1, 3: 1})['7'],
            '0')

    # --- 74139 Decoder ---
    def test_74139_all_selects(self):
        y_pins = ['4', '5', '6', '7']
        for sel in range(4):
            a = sel & 1; b = (sel >> 1) & 1
            with self.subTest(sel=sel):
                outs = self._out('74139', {1: 0, 2: a, 3: b})
                for i, p in enumerate(y_pins):
                    self.assertEqual(outs[p], '0' if i == sel else '1')

    def test_74139_disabled(self):
        outs = self._out('74139', {1: 1, 2: 0, 3: 0})
        for p in ('4', '5', '6', '7'):
            self.assertEqual(outs[p], '1')

    # --- 7447 7-segment ---
    def test_7447_digit_0(self):
        outs = self._out('7447', {7: 0, 1: 0, 2: 0, 6: 0, 3: 1, 4: 1, 5: 1})
        # a-f lit (output 0), g off (output 1)
        for p in ('9', '10', '11', '12', '13', '14'):
            self.assertEqual(outs[p], '0')
        self.assertEqual(outs['15'], '1')

    def test_7447_digit_1(self):
        outs = self._out('7447', {7: 1, 1: 0, 2: 0, 6: 0, 3: 1, 4: 1, 5: 1})
        self.assertEqual(outs['10'], '0')   # ~b lit
        self.assertEqual(outs['11'], '0')   # ~c lit
        self.assertEqual(outs['9'],  '1')   # ~a off

    def test_7447_lamp_test(self):
        outs = self._out('7447', {7: 0, 1: 0, 2: 0, 6: 0, 3: 0, 4: 1, 5: 1})
        for p in ('9', '10', '11', '12', '13', '14', '15'):
            self.assertEqual(outs[p], '0')

    def test_7447_blanking(self):
        outs = self._out('7447', {7: 0, 1: 0, 2: 0, 6: 0, 3: 1, 4: 0, 5: 1})
        for p in ('9', '10', '11', '12', '13', '14', '15'):
            self.assertEqual(outs[p], '1')

    # --- 74147 Priority encoder ---
    def test_74147_no_input(self):
        outs = self._out('74147', {1: 1, 2: 1, 3: 1, 4: 1, 5: 1, 6: 1, 12: 1, 13: 1, 14: 1})
        for p in ('11', '10', '8', '7'):
            self.assertEqual(outs[p], '1')

    def test_74147_i9_active(self):
        # ~I9 (pin 6) = 0 → code 9 (1001), active-low: ~A=0,~B=1,~C=1,~D=0
        outs = self._out('74147', {1: 1, 2: 1, 3: 1, 4: 1, 5: 1, 6: 0, 12: 1, 13: 1, 14: 1})
        self.assertEqual(outs['11'], '0')   # ~A
        self.assertEqual(outs['10'], '1')   # ~B
        self.assertEqual(outs['8'],  '1')   # ~C
        self.assertEqual(outs['7'],  '0')   # ~D

    def test_74147_priority(self):
        # ~I7=0 and ~I3=0 → 7 wins
        outs = self._out('74147', {1: 1, 2: 1, 3: 1, 4: 0, 5: 1, 6: 1, 12: 1, 13: 1, 14: 0})
        self.assertEqual(outs['11'], '0')   # ~A: 7=0111 → ~A=0
        self.assertEqual(outs['10'], '0')   # ~B
        self.assertEqual(outs['8'],  '0')   # ~C
        self.assertEqual(outs['7'],  '1')   # ~D: D=0 → ~D=1

    # --- 74192 BCD counter ---
    def test_74192_count_up(self):
        outs = self._out('74192', {15: 0, 1: 0, 10: 0, 9: 0,
                                    5: 0, 4: 1, 11: 1, 14: 0})
        self.assertEqual(outs['3'], '1')    # QA=1 → count=1
        self.assertEqual(outs['2'], '0')
        self.assertEqual(outs['7'], '0')
        self.assertEqual(outs['6'], '0')
        self.assertEqual(outs['13'], '1')   # ~CARRY = 1

    def test_74192_carry_on_9_to_0(self):
        outs = self._out('74192', {15: 1, 1: 0, 10: 0, 9: 1,
                                    5: 0, 4: 1, 11: 1, 14: 0})
        self.assertEqual(outs['3'],  '0')
        self.assertEqual(outs['13'], '0')   # ~CARRY = 0

    def test_74192_borrow_on_0_to_9(self):
        outs = self._out('74192', {15: 0, 1: 0, 10: 0, 9: 0,
                                    5: 1, 4: 0, 11: 1, 14: 0})
        self.assertEqual(outs['3'],  '1')   # QA=1
        self.assertEqual(outs['6'],  '1')   # QD=1
        self.assertEqual(outs['12'], '0')   # ~BORROW = 0

    def test_74192_clear(self):
        outs = self._out('74192', {15: 1, 1: 1, 10: 1, 9: 0,
                                    5: 1, 4: 1, 11: 1, 14: 1})
        for p in ('3', '2', '7', '6'):
            self.assertEqual(outs[p], '0')

    def test_74192_parallel_load(self):
        # ~LOAD=0 → load DCBA = 0101 = 5
        outs = self._out('74192', {15: 1, 1: 0, 10: 1, 9: 0,
                                    5: 1, 4: 1, 11: 0, 14: 0})
        self.assertEqual(outs['3'], '1')    # QA=1
        self.assertEqual(outs['2'], '0')    # QB=0
        self.assertEqual(outs['7'], '1')    # QC=1
        self.assertEqual(outs['6'], '0')    # QD=0

    # --- 7476 JK flip-flop ---
    def test_7476_set(self):
        # J=1, K=0, CLK=1, ~PRE=1, ~CLR=1 → Q=1
        outs = self._out('7476', {2: 1, 4: 1, 3: 0, 5: 1, 1: 1,
                                   '1Q_prev': 0,
                                   10: 1, 12: 1, 11: 0, 13: 1, 9: 1,
                                   '2Q_prev': 0})
        self.assertEqual(outs['6'], '1')
        self.assertEqual(outs['7'], '0')

    def test_7476_clear_async(self):
        # ~CLR=0 (active-low): Q forced to 0 regardless of clock
        outs = self._out('7476', {2: 1, 4: 1, 3: 1, 5: 1, 1: 0,
                                   '1Q_prev': 1,
                                   10: 1, 12: 1, 11: 1, 13: 1, 9: 1,
                                   '2Q_prev': 0})
        self.assertEqual(outs['6'], '0')
        self.assertEqual(outs['7'], '1')

    # --- Unpowered ---
    def test_unpowered_outputs_empty(self):
        t = self._trace('7400', {1: 1, 2: 1}, powered=False)
        self.assertEqual(t['steps'][1]['state']['outputs'], {})

    def test_unpowered_explanation_key(self):
        t = self._trace('7400', {1: 1, 2: 1}, powered=False)
        self.assertEqual(t['steps'][0]['explanation_key'], 'ics.unpowered')

    # --- Floating input ---
    def test_floating_input_treated_as_1(self):
        # Float pin 2 → treated as 1; NAND(1,1)=0
        t = self._trace('7400', {1: 1})
        outs = t['steps'][1]['state']['outputs']
        self.assertEqual(outs['3'], '0')

    def test_floating_input_warning_recorded(self):
        t = self._trace('7400', {1: 1})
        warnings = t['steps'][1]['state']['warnings']
        self.assertTrue(any('floating_input' in w for w in warnings))

    def test_floating_input_explanation_key(self):
        t = self._trace('7400', {1: 1})
        self.assertEqual(t['steps'][1]['explanation_key'], 'ics.floating_input')

    # --- Input validation ---
    def test_unknown_chip_raises(self):
        with self.assertRaises(ValueError):
            ics_trace('7999', {1: 0})

    def test_invalid_pin_value_raises(self):
        with self.assertRaises(ValueError):
            ics_trace('7400', {1: 2})

    def test_non_dict_inputs_raises(self):
        with self.assertRaises(ValueError):
            ics_trace('7400', [1, 0])


class IcsCheckerTests(unittest.TestCase):
    def test_correct_nand(self):
        spec = {'chip_id': '7400', 'pin_inputs': {'1': 1, '2': 1}, 'powered': True}
        self.assertTrue(check_ics(spec, {'3': '0'})['correct'])

    def test_wrong_nand(self):
        spec = {'chip_id': '7400', 'pin_inputs': {'1': 1, '2': 1}, 'powered': True}
        result = check_ics(spec, {'3': '1'})
        self.assertFalse(result['correct'])
        self.assertEqual(result['error_category'], 'wrong_output')

    def test_wrong_pin(self):
        spec = {'chip_id': '7400', 'pin_inputs': {'1': 1, '2': 1}, 'powered': True}
        result = check_ics(spec, {'99': '0'})
        self.assertEqual(result['error_category'], 'wrong_pin')

    def test_invalid_format(self):
        spec = {'chip_id': '7400', 'pin_inputs': {'1': 1, '2': 1}, 'powered': True}
        self.assertEqual(check_ics(spec, 'not_a_dict')['error_category'], 'invalid_format')

    def test_7447_lights_segment_on_zero_output(self):
        """Classic viva: 7447 lights a segment when output is 0 (active-low driver)."""
        spec = {'chip_id': '7447', 'pin_inputs': {
            '7': 0, '1': 0, '2': 0, '6': 0, '3': 1, '4': 1, '5': 1
        }}
        self.assertTrue(check_ics(spec, {'9': '0'})['correct'])

    def test_7483_inverted_carry_note(self):
        """7483 carry out is inverted when used as subtractor (viva point).

        Subtract 5 - 3: A=5 (0101), B=~3 (1100) with C0=1 gives 2's complement of 3.
        5 + 12 + 1 = 18 → S=2 (0010) with C4=1.
        C4=1 (carry out present) means NO BORROW — result is positive.
        This inverted carry behaviour is the classic 7483 viva question.
        Source: TI SN7483A datasheet; RVCE Lab Manual Exp 1 adder/subtractor circuit.
        """
        # A=5 (0101): A1=1,A2=0,A3=1,A4=0 → pins A1=12,A2=8,A3=4,A4=2
        # B=~3=1100: B1=0,B2=0,B3=1,B4=1 → pins B1=11,B2=7,B3=5,B4=1
        # C0=1 (pin 14)
        spec = {'chip_id': '7483',
                'pin_inputs': {'12': 1, '8': 0, '4': 1, '2': 0,   # A=5
                               '11': 0, '7': 0, '5': 1, '1': 1,   # B=~3=12
                               '14': 1}}                             # C0=1
        result = check_ics(spec, {'15': '1'})   # C4=1 → no borrow
        self.assertTrue(result['correct'])


if __name__ == '__main__':
    unittest.main()
