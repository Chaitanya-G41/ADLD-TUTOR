"""Tests for the flipflop domain engine."""
import sys
import os
import unittest

sys.path.insert(0, os.path.dirname(__file__))

from flipflop import flipflop_trace, check_flipflop
from steptrace import validate_trace
from vectorcheck import run_vectors


def make_trace(inp: dict):
    return flipflop_trace(inp['ff_type'], inp['inputs'], inp.get('trigger', 'posedge'))


class TestFlipFlopTrace(unittest.TestCase):

    # ---- SR flip-flop -------------------------------------------------------

    def test_sr_set(self):
        trace = flipflop_trace('sr', [{'S': 1, 'R': 0}])
        validate_trace(trace)
        self.assertEqual(trace['steps'][1]['state']['Q'], '1')
        self.assertEqual(trace['steps'][1]['state']['Q_bar'], '0')
        self.assertEqual(trace['steps'][1]['state']['action'], 'set')

    def test_sr_reset(self):
        trace = flipflop_trace('sr', [{'S': 1, 'R': 0}, {'S': 0, 'R': 1}])
        validate_trace(trace)
        self.assertEqual(trace['steps'][2]['state']['Q'], '0')
        self.assertEqual(trace['steps'][2]['state']['action'], 'reset')

    def test_sr_hold(self):
        trace = flipflop_trace('sr', [{'S': 0, 'R': 0}])
        validate_trace(trace)
        self.assertEqual(trace['steps'][1]['state']['Q'], '0')
        self.assertEqual(trace['steps'][1]['state']['action'], 'hold')

    def test_sr_hold_after_set(self):
        trace = flipflop_trace('sr', [{'S': 1, 'R': 0}, {'S': 0, 'R': 0}])
        validate_trace(trace)
        self.assertEqual(trace['steps'][2]['state']['Q'], '1')
        self.assertEqual(trace['steps'][2]['state']['action'], 'hold')

    def test_sr_invalid(self):
        trace = flipflop_trace('sr', [{'S': 1, 'R': 1}])
        validate_trace(trace)
        self.assertEqual(trace['steps'][1]['state']['Q'], '_')
        self.assertEqual(trace['steps'][1]['state']['action'], 'invalid')

    def test_sr_characteristic_equation(self):
        """Q(t+1) = S + R'Q. Verify for all S,R,Q combos where S·R=0."""
        for q_init in (0, 1):
            for s in (0, 1):
                for r in (0, 1):
                    if s == 1 and r == 1:
                        continue
                    # Set initial state
                    if q_init == 1:
                        pre = [{'S': 1, 'R': 0}]
                    else:
                        pre = [{'S': 0, 'R': 1}]
                    trace = flipflop_trace('sr', pre + [{'S': s, 'R': r}])
                    q_next = trace['steps'][-1]['state']['Q']
                    expected = str(s | ((1 - r) & q_init))
                    self.assertEqual(q_next, expected, f'SR({s},{r},Q={q_init}): expected {expected}')

    # ---- D flip-flop --------------------------------------------------------

    def test_d_sequence(self):
        inputs = [{'D': v} for v in [1, 0, 1, 1, 0]]
        trace = flipflop_trace('d', inputs)
        validate_trace(trace)
        q_values = [trace['steps'][i]['state']['Q'] for i in range(1, 6)]
        self.assertEqual(q_values, ['1', '0', '1', '1', '0'])

    def test_d_captures(self):
        trace = flipflop_trace('d', [{'D': 1}])
        self.assertEqual(trace['steps'][1]['state']['Q'], '1')
        self.assertEqual(trace['steps'][1]['state']['action'], 'capture')

    # ---- JK flip-flop -------------------------------------------------------

    def test_jk_toggle(self):
        trace = flipflop_trace('jk', [{'J': 1, 'K': 1}, {'J': 1, 'K': 1}])
        validate_trace(trace)
        self.assertEqual(trace['steps'][1]['state']['Q'], '1')
        self.assertEqual(trace['steps'][1]['state']['action'], 'toggle')
        self.assertEqual(trace['steps'][2]['state']['Q'], '0')
        self.assertEqual(trace['steps'][2]['state']['action'], 'toggle')

    def test_jk_hold(self):
        trace = flipflop_trace('jk', [{'J': 0, 'K': 0}])
        validate_trace(trace)
        self.assertEqual(trace['steps'][1]['state']['Q'], '0')
        self.assertEqual(trace['steps'][1]['state']['action'], 'hold')

    def test_jk_set(self):
        trace = flipflop_trace('jk', [{'J': 1, 'K': 0}])
        validate_trace(trace)
        self.assertEqual(trace['steps'][1]['state']['Q'], '1')
        self.assertEqual(trace['steps'][1]['state']['action'], 'set')

    def test_jk_reset(self):
        trace = flipflop_trace('jk', [{'J': 1, 'K': 0}, {'J': 0, 'K': 1}])
        validate_trace(trace)
        self.assertEqual(trace['steps'][2]['state']['Q'], '0')
        self.assertEqual(trace['steps'][2]['state']['action'], 'reset')

    def test_jk_characteristic_equation(self):
        """Q(t+1) = J·Q' + K'·Q. Verify for all J,K,Q combos."""
        for q_init in (0, 1):
            for j in (0, 1):
                for k in (0, 1):
                    if q_init == 1:
                        pre = [{'J': 1, 'K': 0}]
                    else:
                        pre = [{'J': 0, 'K': 1}]
                    trace = flipflop_trace('jk', pre + [{'J': j, 'K': k}])
                    q_next = int(trace['steps'][-1]['state']['Q'])
                    expected = (j & (1 - q_init)) | ((1 - k) & q_init)
                    self.assertEqual(q_next, expected, f'JK({j},{k},Q={q_init}): expected {expected}')

    # ---- T flip-flop --------------------------------------------------------

    def test_t_toggle_sequence(self):
        inputs = [{'T': 1}] * 4
        trace = flipflop_trace('t', inputs)
        validate_trace(trace)
        expected = ['1', '0', '1', '0']
        actual = [trace['steps'][i]['state']['Q'] for i in range(1, 5)]
        self.assertEqual(actual, expected)

    def test_t_hold(self):
        trace = flipflop_trace('t', [{'T': 0}])
        validate_trace(trace)
        self.assertEqual(trace['steps'][1]['state']['Q'], '0')
        self.assertEqual(trace['steps'][1]['state']['action'], 'hold')

    def test_t_characteristic_equation(self):
        """Q(t+1) = T ⊕ Q."""
        for q_init in (0, 1):
            for t in (0, 1):
                if q_init == 1:
                    pre = [{'T': 1}]
                else:
                    pre = []
                trace = flipflop_trace('t', pre + [{'T': t}])
                q_next = int(trace['steps'][-1]['state']['Q'])
                expected = t ^ q_init
                self.assertEqual(q_next, expected, f'T({t},Q={q_init}): expected {expected}')

    # ---- Master-slave JK ----------------------------------------------------

    def test_masterslave_jk_toggles_once(self):
        """With master-slave trigger and J=K=1, Q toggles exactly once per clock cycle."""
        trace = flipflop_trace('jk', [{'J': 1, 'K': 1}, {'J': 1, 'K': 1}], trigger='masterslave')
        validate_trace(trace)
        self.assertEqual(trace['steps'][1]['state']['Q'], '1')
        self.assertEqual(trace['steps'][2]['state']['Q'], '0')

    def test_masterslave_note_present(self):
        """A note about race-around prevention must appear on J=K=1 steps."""
        trace = flipflop_trace('jk', [{'J': 1, 'K': 1}], trigger='masterslave')
        validate_trace(trace)
        self.assertIn('note', trace['steps'][1])
        self.assertIn('race', trace['steps'][1]['note'].lower())

    # ---- Triggers -----------------------------------------------------------

    def test_negedge_trigger(self):
        trace = flipflop_trace('d', [{'D': 1}], trigger='negedge')
        validate_trace(trace)
        self.assertEqual(trace['steps'][1]['state']['Q'], '1')

    def test_highlevel_trigger(self):
        trace = flipflop_trace('sr', [{'S': 1, 'R': 0}], trigger='highlevel')
        validate_trace(trace)
        self.assertEqual(trace['steps'][1]['state']['Q'], '1')

    # ---- Trace structure ----------------------------------------------------

    def test_step0_no_changes(self):
        trace = flipflop_trace('d', [{'D': 1}])
        self.assertEqual(trace['steps'][0]['changed'], [])

    def test_step_indexes_sequential(self):
        trace = flipflop_trace('jk', [{'J': 1, 'K': 0}, {'J': 0, 'K': 1}, {'J': 1, 'K': 1}])
        for i, step in enumerate(trace['steps']):
            self.assertEqual(step['index'], i)

    def test_domain_is_flipflop(self):
        trace = flipflop_trace('sr', [{'S': 0, 'R': 0}])
        self.assertEqual(trace['domain'], 'flipflop')

    def test_q_bar_complements_q(self):
        trace = flipflop_trace('jk', [{'J': 1, 'K': 0}, {'J': 1, 'K': 1}, {'J': 0, 'K': 1}])
        for step in trace['steps']:
            q = step['state']['Q']
            q_bar = step['state']['Q_bar']
            if q != '_':
                self.assertNotEqual(q, q_bar)

    # ---- Validation errors --------------------------------------------------

    def test_invalid_ff_type(self):
        with self.assertRaises(ValueError):
            flipflop_trace('xor', [{'D': 0}])

    def test_invalid_trigger(self):
        with self.assertRaises(ValueError):
            flipflop_trace('d', [{'D': 0}], trigger='clock')

    def test_invalid_input_missing_key(self):
        with self.assertRaises(ValueError):
            flipflop_trace('sr', [{'S': 1}])

    def test_invalid_input_bad_value(self):
        with self.assertRaises(ValueError):
            flipflop_trace('d', [{'D': 2}])

    def test_empty_inputs(self):
        with self.assertRaises(ValueError):
            flipflop_trace('d', [])

    # ---- Checker ------------------------------------------------------------

    def test_check_correct(self):
        result = check_flipflop(
            {'ff_type': 'sr', 'inputs': [{'S': 1, 'R': 0}], 'trigger': 'posedge', 'cycle': 1},
            '1'
        )
        self.assertTrue(result['correct'])
        self.assertIsNone(result['error_category'])

    def test_check_wrong_state(self):
        # Q=1 after set; answering '0' is the complement, so complement_given fires.
        result = check_flipflop(
            {'ff_type': 'sr', 'inputs': [{'S': 1, 'R': 0}], 'trigger': 'posedge', 'cycle': 1},
            '0'
        )
        self.assertFalse(result['correct'])
        self.assertEqual(result['error_category'], 'complement_given')

    def test_check_wrong_state_after_hold(self):
        # After hold Q=0, answering '1' is the complement → complement_given.
        # To get pure wrong_state we need an invalid state.
        result = check_flipflop(
            {'ff_type': 'sr', 'inputs': [{'S': 1, 'R': 1}], 'trigger': 'posedge', 'cycle': 1},
            '0'
        )
        self.assertFalse(result['correct'])
        self.assertEqual(result['error_category'], 'wrong_state')

    def test_check_complement_given(self):
        result = check_flipflop(
            {'ff_type': 'd', 'inputs': [{'D': 1}], 'trigger': 'posedge', 'cycle': 1},
            '0'
        )
        self.assertFalse(result['correct'])
        self.assertEqual(result['error_category'], 'complement_given')

    def test_check_integer_answer(self):
        result = check_flipflop(
            {'ff_type': 'd', 'inputs': [{'D': 1}], 'trigger': 'posedge', 'cycle': 1},
            1
        )
        self.assertTrue(result['correct'])

    def test_check_invalid_format(self):
        result = check_flipflop(
            {'ff_type': 'd', 'inputs': [{'D': 1}], 'trigger': 'posedge', 'cycle': 1},
            'x'
        )
        self.assertFalse(result['correct'])
        self.assertEqual(result['error_category'], 'invalid_format')

    def test_check_invalid_format_bool(self):
        result = check_flipflop(
            {'ff_type': 'd', 'inputs': [{'D': 1}], 'trigger': 'posedge', 'cycle': 1},
            True
        )
        self.assertFalse(result['correct'])
        self.assertEqual(result['error_category'], 'invalid_format')

    def test_check_invalid_format_bad_spec(self):
        result = check_flipflop(
            {'ff_type': 'xx', 'inputs': [{'D': 1}], 'trigger': 'posedge', 'cycle': 1},
            '0'
        )
        self.assertFalse(result['correct'])
        self.assertEqual(result['error_category'], 'invalid_format')

    def test_check_invalid_state(self):
        """SR forbidden state: any answer should be wrong_state."""
        result = check_flipflop(
            {'ff_type': 'sr', 'inputs': [{'S': 1, 'R': 1}], 'trigger': 'posedge', 'cycle': 1},
            '0'
        )
        self.assertFalse(result['correct'])
        self.assertEqual(result['error_category'], 'wrong_state')

    # ---- Vectors ------------------------------------------------------------

    def test_vectors(self):
        run_vectors(self, 'flipflop', make_trace)


if __name__ == '__main__':
    unittest.main()
