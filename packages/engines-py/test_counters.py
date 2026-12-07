"""Tests for the counters domain engine."""
import sys
import os
import unittest

sys.path.insert(0, os.path.dirname(__file__))

from steptrace import validate_trace
from vectorcheck import run_vectors
from counters import counters_trace, check_counters


class TestCountersTrace(unittest.TestCase):

    def _run(self, **kwargs):
        trace = counters_trace(**kwargs)
        validate_trace(trace)
        return trace

    # ------------------------------------------------------------------
    # Basic structure
    # ------------------------------------------------------------------

    def test_step_zero_has_no_changes(self):
        trace = self._run(counter_type='sync', mod=16, cycles=4)
        self.assertEqual(trace['steps'][0]['changed'], [])

    def test_step_count_increases(self):
        trace = self._run(counter_type='sync', mod=16, cycles=4, initial=0)
        for i, step in enumerate(trace['steps']):
            self.assertEqual(step['index'], i)

    def test_domain_is_counters(self):
        trace = self._run(counter_type='ripple', mod=16, cycles=2)
        self.assertEqual(trace['domain'], 'counters')

    # ------------------------------------------------------------------
    # Ripple counter
    # ------------------------------------------------------------------

    def test_ripple_16cycle_sequence(self):
        trace = self._run(counter_type='ripple', mod=16, cycles=16, initial=0)
        counts = [s['state']['count'] for s in trace['steps']]
        # 17 steps: initial state + 16 clock cycles; wraps from 15 back to 0
        self.assertEqual(counts, list(range(16)) + [0])

    def test_ripple_has_propagation(self):
        trace = self._run(counter_type='ripple', mod=16, cycles=4, initial=0)
        for step in trace['steps'][1:]:
            self.assertIn('propagation', step['state'])

    def test_ripple_carry_on_wrap(self):
        trace = self._run(counter_type='ripple', mod=16, cycles=16, initial=0)
        # Last step wraps from 15 -> 0, carry_out should be '1'
        last = trace['steps'][-1]
        self.assertEqual(last['state']['carry_out'], '1')

    # ------------------------------------------------------------------
    # Synchronous counter
    # ------------------------------------------------------------------

    def test_sync_16cycle_sequence(self):
        trace = self._run(counter_type='sync', mod=16, cycles=16, initial=0)
        counts = [s['state']['count'] for s in trace['steps']]
        # 17 steps: initial state + 16 clock cycles; wraps from 15 back to 0
        self.assertEqual(counts, list(range(16)) + [0])

    def test_sync_down_sequence(self):
        trace = self._run(counter_type='sync', mod=16, cycles=4, direction='down', initial=15)
        counts = [s['state']['count'] for s in trace['steps']]
        self.assertEqual(counts, [15, 14, 13, 12, 11])

    def test_sync_q_is_4bit_binary(self):
        trace = self._run(counter_type='sync', mod=16, cycles=4)
        for step in trace['steps']:
            q = step['state']['Q']
            self.assertEqual(len(q), 4)
            self.assertTrue(all(c in '01' for c in q))

    # ------------------------------------------------------------------
    # Mod-N counter
    # ------------------------------------------------------------------

    def test_mod10_bcd_sequence(self):
        trace = self._run(counter_type='mod', mod=10, cycles=10, initial=0)
        counts = [s['state']['count'] for s in trace['steps']]
        self.assertEqual(counts, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 0])

    def test_mod10_down(self):
        trace = self._run(counter_type='mod', mod=10, cycles=10, direction='down', initial=9)
        counts = [s['state']['count'] for s in trace['steps']]
        self.assertEqual(counts, [9, 8, 7, 6, 5, 4, 3, 2, 1, 0, 9])

    def test_mod6_sequence(self):
        trace = self._run(counter_type='mod', mod=6, cycles=7, initial=0)
        counts = [s['state']['count'] for s in trace['steps']]
        self.assertEqual(counts, [0, 1, 2, 3, 4, 5, 0, 1])

    def test_mod10_carry_at_9(self):
        trace = self._run(counter_type='mod', mod=10, cycles=10, initial=0)
        # Cycle 10: 9 -> 0, carry
        last = trace['steps'][-1]
        self.assertEqual(last['state']['carry_out'], '1')

    # ------------------------------------------------------------------
    # Self-correcting counter
    # ------------------------------------------------------------------

    def test_selfc_mod5_sequence(self):
        trace = self._run(counter_type='selfc', mod=5, cycles=10, initial=4)
        counts = [s['state']['count'] for s in trace['steps'][1:]]
        self.assertEqual(counts, [6, 7, 3, 1, 4, 6, 7, 3, 1, 4])

    def test_selfc_mod5_invalid_initial(self):
        trace = self._run(counter_type='selfc', mod=5, cycles=1, initial=0)
        # 0 is not in {1,3,4,6,7}, so it's invalid
        self.assertTrue(trace['steps'][0]['state']['invalid_state'])
        # Next step must correct to 4
        self.assertEqual(trace['steps'][1]['state']['count'], 4)

    def test_selfc_mod10_invalid_to_valid(self):
        trace = self._run(counter_type='selfc', mod=10, cycles=2, initial=12)
        self.assertTrue(trace['steps'][0]['state']['invalid_state'])
        self.assertEqual(trace['steps'][1]['state']['count'], 0)
        self.assertFalse(trace['steps'][1]['state']['invalid_state'])

    def test_selfc_mod10_invalid_11(self):
        trace = self._run(counter_type='selfc', mod=10, cycles=2, initial=11)
        self.assertTrue(trace['steps'][0]['state']['invalid_state'])
        self.assertEqual(trace['steps'][1]['state']['count'], 0)

    def test_selfc_valid_state_advances(self):
        trace = self._run(counter_type='selfc', mod=10, cycles=4, initial=0)
        counts = [s['state']['count'] for s in trace['steps']]
        self.assertEqual(counts, [0, 1, 2, 3, 4])

    # ------------------------------------------------------------------
    # 74192 BCD counter
    # ------------------------------------------------------------------

    def test_ic74192_up_sequence(self):
        trace = self._run(counter_type='ic74192', mod=10, cycles=10, initial=0)
        counts = [s['state']['count'] for s in trace['steps']]
        self.assertEqual(counts, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 0])

    def test_ic74192_down_sequence(self):
        trace = self._run(counter_type='ic74192', mod=10, cycles=10, direction='down', initial=9)
        counts = [s['state']['count'] for s in trace['steps']]
        self.assertEqual(counts, [9, 8, 7, 6, 5, 4, 3, 2, 1, 0, 9])

    def test_ic74192_carry_on_9_to_0(self):
        trace = self._run(counter_type='ic74192', mod=10, cycles=10, initial=0)
        last = trace['steps'][-1]
        self.assertEqual(last['state']['carry_out'], '1')
        self.assertEqual(last['state']['borrow_out'], '0')

    def test_ic74192_borrow_on_0_to_9(self):
        trace = self._run(counter_type='ic74192', mod=10, cycles=10, direction='down', initial=9)
        last = trace['steps'][-1]
        self.assertEqual(last['state']['borrow_out'], '1')
        self.assertEqual(last['state']['carry_out'], '0')

    def test_ic74192_mod_must_be_10(self):
        with self.assertRaises(ValueError):
            counters_trace(counter_type='ic74192', mod=8, cycles=4)

    # ------------------------------------------------------------------
    # Input validation
    # ------------------------------------------------------------------

    def test_bad_counter_type(self):
        with self.assertRaises(ValueError):
            counters_trace(counter_type='bogus', mod=10, cycles=4)

    def test_bad_mod_low(self):
        with self.assertRaises(ValueError):
            counters_trace(counter_type='mod', mod=1, cycles=4)

    def test_bad_mod_high(self):
        with self.assertRaises(ValueError):
            counters_trace(counter_type='mod', mod=17, cycles=4)

    def test_bad_cycles(self):
        with self.assertRaises(ValueError):
            counters_trace(counter_type='sync', mod=16, cycles=0)

    def test_bad_direction(self):
        with self.assertRaises(ValueError):
            counters_trace(counter_type='sync', mod=16, cycles=4, direction='sideways')

    def test_bad_initial(self):
        with self.assertRaises(ValueError):
            counters_trace(counter_type='sync', mod=16, cycles=4, initial=16)

    # ------------------------------------------------------------------
    # Shared vectors
    # ------------------------------------------------------------------

    def test_vectors(self):
        def make_trace(inp):
            return counters_trace(
                counter_type=inp['counter_type'],
                mod=inp['mod'],
                cycles=inp.get('cycles', 16),
                direction=inp.get('direction', 'up'),
                initial=inp.get('initial', 0),
            )
        run_vectors(self, 'counters', make_trace)


class TestCheckCounters(unittest.TestCase):

    def test_correct_answer(self):
        result = check_counters({'counter_type': 'sync', 'mod': 16, 'direction': 'up', 'initial': 0, 'cycle': 5}, 5)
        self.assertTrue(result['correct'])

    def test_wrong_count(self):
        result = check_counters({'counter_type': 'sync', 'mod': 16, 'direction': 'up', 'initial': 0, 'cycle': 5}, 10)
        self.assertFalse(result['correct'])
        self.assertEqual(result['error_category'], 'wrong_count')

    def test_off_by_one(self):
        result = check_counters({'counter_type': 'sync', 'mod': 16, 'direction': 'up', 'initial': 0, 'cycle': 5}, 4)
        self.assertFalse(result['correct'])
        self.assertEqual(result['error_category'], 'off_by_one')

    def test_wrong_direction(self):
        # Up from 0, cycle 3 -> count 3. Down from 0, cycle 3 -> 13 (mod 16). Give 13.
        result = check_counters({'counter_type': 'sync', 'mod': 16, 'direction': 'up', 'initial': 0, 'cycle': 3}, 13)
        self.assertFalse(result['correct'])
        self.assertEqual(result['error_category'], 'wrong_direction')

    def test_invalid_format(self):
        result = check_counters({'counter_type': 'sync', 'mod': 16, 'direction': 'up', 'initial': 0, 'cycle': 5}, 'abc')
        self.assertFalse(result['correct'])
        self.assertEqual(result['error_category'], 'invalid_format')

    def test_integer_text_accepted(self):
        result = check_counters({'counter_type': 'mod', 'mod': 10, 'direction': 'up', 'initial': 0, 'cycle': 7}, '7')
        self.assertTrue(result['correct'])


if __name__ == '__main__':
    unittest.main()
