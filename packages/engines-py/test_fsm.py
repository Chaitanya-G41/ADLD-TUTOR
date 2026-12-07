"""Tests for the fsm domain engine."""
import unittest

from fsm import check_fsm, fsm_implication, fsm_trace
from steptrace import validate_trace
from vectorcheck import run_vectors

# ---------------------------------------------------------------------------
# Shared test machines
# ---------------------------------------------------------------------------

MOORE_1011 = dict(
    machine_type='moore',
    states=['S0', 'S1', 'S2', 'S3', 'S4'],
    transitions={
        'S0': {'0': 'S0', '1': 'S1'},
        'S1': {'0': 'S2', '1': 'S1'},
        'S2': {'0': 'S0', '1': 'S3'},
        'S3': {'0': 'S2', '1': 'S4'},
        'S4': {'0': 'S2', '1': 'S1'},
    },
    initial_state='S0',
    output_map={'S0': '0', 'S1': '0', 'S2': '0', 'S3': '0', 'S4': '1'},
)

MEALY_11 = dict(
    machine_type='mealy',
    states=['A', 'B'],
    transitions={
        'A': {'0': 'A', '1': 'B'},
        'B': {'0': 'A', '1': 'B'},
    },
    initial_state='A',
    output_map={
        'A': {'0': '0', '1': '0'},
        'B': {'0': '0', '1': '1'},
    },
)

IMPLICATION_4STATE = dict(
    machine_type='moore',
    states=['A', 'B', 'C', 'D'],
    transitions={
        'A': {'0': 'B', '1': 'C'},
        'B': {'0': 'A', '1': 'D'},
        'C': {'0': 'D', '1': 'A'},
        'D': {'0': 'C', '1': 'B'},
    },
    output_map={'A': '0', 'B': '0', 'C': '1', 'D': '1'},
)


def _make_trace(inp):
    """Dispatch on inp['fn'] to call the right function."""
    if inp.get('fn') == 'implication':
        return fsm_implication(inp['machine_type'], inp['states'], inp['transitions'], inp['output_map'])
    return fsm_trace(
        inp['machine_type'], inp['states'], inp['transitions'],
        inp['initial_state'], inp['input_sequence'], inp['output_map'],
    )


class FsmSharedVectorsTests(unittest.TestCase):
    def test_shared_vectors(self):
        run_vectors(self, 'fsm', _make_trace)


class FsmTraceTests(unittest.TestCase):
    def test_moore_step0_has_no_input(self):
        trace = fsm_trace(**MOORE_1011, input_sequence=[1, 0, 1, 1])
        step0 = trace['steps'][0]
        self.assertEqual(step0['state']['input'], '-')
        self.assertEqual(step0['state']['cycle'], 0)
        self.assertEqual(step0['changed'], [])

    def test_moore_1011_final_state(self):
        trace = fsm_trace(**MOORE_1011, input_sequence=[1, 0, 1, 1])
        final = trace['steps'][-1]['state']
        self.assertEqual(final['state'], 'S4')
        self.assertEqual(final['output'], '1')

    def test_moore_1011_step_count(self):
        trace = fsm_trace(**MOORE_1011, input_sequence=[1, 0, 1, 1])
        # 4 inputs + 1 initial step
        self.assertEqual(len(trace['steps']), 5)

    def test_moore_step0_initial_output(self):
        trace = fsm_trace(**MOORE_1011, input_sequence=[1])
        self.assertEqual(trace['steps'][0]['state']['output'], '0')  # S0 output

    def test_mealy_step0_has_dash_output(self):
        trace = fsm_trace(**MEALY_11, input_sequence=[1, 1])
        step0 = trace['steps'][0]
        self.assertEqual(step0['state']['output'], '-')
        self.assertEqual(step0['changed'], [])

    def test_mealy_11_overlapping(self):
        # Input 0,1,1,0,1,1 should produce outputs 0,0,1,0,0,1
        trace = fsm_trace(**MEALY_11, input_sequence=[0, 1, 1, 0, 1, 1])
        outputs = [s['state']['output'] for s in trace['steps'][1:]]
        self.assertEqual(outputs, ['0', '0', '1', '0', '0', '1'])

    def test_mealy_no_consecutive_ones(self):
        trace = fsm_trace(**MEALY_11, input_sequence=[1, 0, 1, 0])
        outputs = [s['state']['output'] for s in trace['steps'][1:]]
        self.assertEqual(outputs, ['0', '0', '0', '0'])

    def test_trace_validates(self):
        for seq in ([1, 0, 1, 1], [0, 0, 0, 0], [1, 1, 1, 1]):
            trace = fsm_trace(**MOORE_1011, input_sequence=seq)
            validate_trace(trace)

    def test_domain_is_fsm(self):
        trace = fsm_trace(**MOORE_1011, input_sequence=[1])
        self.assertEqual(trace['domain'], 'fsm')

    def test_step_indices_are_sequential(self):
        trace = fsm_trace(**MOORE_1011, input_sequence=[1, 0, 1, 1])
        for i, step in enumerate(trace['steps']):
            self.assertEqual(step['index'], i)

    def test_explanation_keys_mealy(self):
        trace = fsm_trace(**MEALY_11, input_sequence=[0, 1])
        self.assertEqual(trace['steps'][0]['explanation_key'], 'fsm.start')
        for step in trace['steps'][1:]:
            self.assertEqual(step['explanation_key'], 'fsm.mealy.transition')

    def test_explanation_keys_moore(self):
        trace = fsm_trace(**MOORE_1011, input_sequence=[1, 0])
        self.assertEqual(trace['steps'][0]['explanation_key'], 'fsm.start')
        for step in trace['steps'][1:]:
            self.assertEqual(step['explanation_key'], 'fsm.moore.transition')

    def test_t_flipflop_toggles(self):
        # 4 toggles should return to initial state Q0
        ff = dict(
            machine_type='moore',
            states=['Q0', 'Q1'],
            transitions={'Q0': {'0': 'Q0', '1': 'Q1'}, 'Q1': {'0': 'Q1', '1': 'Q0'}},
            initial_state='Q0',
            output_map={'Q0': '0', 'Q1': '1'},
        )
        trace = fsm_trace(**ff, input_sequence=[1, 1, 1, 1])
        self.assertEqual(trace['steps'][-1]['state']['state'], 'Q0')
        self.assertEqual(trace['steps'][-1]['state']['output'], '0')

    def test_empty_input_sequence(self):
        trace = fsm_trace(**MOORE_1011, input_sequence=[])
        self.assertEqual(len(trace['steps']), 1)
        self.assertEqual(trace['steps'][0]['state']['state'], 'S0')


class FsmImplicationTests(unittest.TestCase):
    def test_4state_equivalent_pairs(self):
        trace = fsm_implication(**IMPLICATION_4STATE)
        final = trace['steps'][-1]['state']
        self.assertIn('A-B', final['equivalent_pairs'])
        self.assertIn('C-D', final['equivalent_pairs'])

    def test_4state_reduced_to_2(self):
        trace = fsm_implication(**IMPLICATION_4STATE)
        final = trace['steps'][-1]['state']
        self.assertEqual(len(final['reduced_states']), 2)

    def test_4state_x_pairs(self):
        trace = fsm_implication(**IMPLICATION_4STATE)
        final = trace['steps'][-1]['state']
        for pair in ('A-C', 'A-D', 'B-C', 'B-D'):
            self.assertEqual(final['table'][pair], 'X', f'{pair} should be distinguishable')

    def test_phase_sequence(self):
        trace = fsm_implication(**IMPLICATION_4STATE)
        phases = [s['state']['phase'] for s in trace['steps']]
        self.assertEqual(phases[0], 'init')
        self.assertEqual(phases[1], 'output_check')
        self.assertEqual(phases[-1], 'result')

    def test_step0_changed_empty(self):
        trace = fsm_implication(**IMPLICATION_4STATE)
        self.assertEqual(trace['steps'][0]['changed'], [])

    def test_implication_validates(self):
        trace = fsm_implication(**IMPLICATION_4STATE)
        validate_trace(trace)

    def test_already_minimal_no_equivalent_pairs(self):
        # A 2-state machine where both states have different outputs has no equivalent pairs
        machine = dict(
            machine_type='moore',
            states=['X', 'Y'],
            transitions={'X': {'0': 'Y', '1': 'X'}, 'Y': {'0': 'X', '1': 'Y'}},
            output_map={'X': '0', 'Y': '1'},
        )
        trace = fsm_implication(**machine)
        final = trace['steps'][-1]['state']
        self.assertEqual(final['equivalent_pairs'], [])
        self.assertEqual(len(final['reduced_states']), 2)

    def test_all_states_equivalent(self):
        # All states have same output and same transitions (identity machine)
        machine = dict(
            machine_type='moore',
            states=['A', 'B'],
            transitions={'A': {'0': 'A', '1': 'B'}, 'B': {'0': 'A', '1': 'B'}},
            output_map={'A': '0', 'B': '0'},
        )
        trace = fsm_implication(**machine)
        final = trace['steps'][-1]['state']
        self.assertIn('A-B', final['equivalent_pairs'])
        self.assertEqual(len(final['reduced_states']), 1)


class FsmCheckerTests(unittest.TestCase):
    def _moore_spec(self, question='output_sequence'):
        return {**MOORE_1011, 'input_sequence': [1, 0, 1, 1], 'question': question}

    def _mealy_spec(self, question='output_sequence'):
        return {**MEALY_11, 'input_sequence': [0, 1, 1, 0, 1, 1], 'question': question}

    def test_correct_output_sequence_moore(self):
        # Moore outputs after consuming 1,0,1,1: S1=0, S2=0, S3=0, S4=1
        result = check_fsm(self._moore_spec(), '0001')
        self.assertTrue(result['correct'])

    def test_wrong_output_sequence(self):
        result = check_fsm(self._moore_spec(), '0000')
        self.assertEqual(result['error_category'], 'wrong_output')

    def test_correct_final_state(self):
        result = check_fsm(self._moore_spec('final_state'), 'S4')
        self.assertTrue(result['correct'])

    def test_wrong_final_state(self):
        result = check_fsm(self._moore_spec('final_state'), 'S0')
        self.assertEqual(result['error_category'], 'wrong_state')

    def test_correct_mealy_output_sequence(self):
        result = check_fsm(self._mealy_spec(), '001001')
        self.assertTrue(result['correct'])

    def test_invalid_format_non_binary(self):
        result = check_fsm(self._moore_spec(), 'abc')
        self.assertEqual(result['error_category'], 'invalid_format')

    def test_invalid_format_state_not_in_states(self):
        result = check_fsm(self._moore_spec('final_state'), 'Z')
        self.assertEqual(result['error_category'], 'invalid_format')

    def test_invalid_format_non_string_answer(self):
        result = check_fsm(self._moore_spec(), 123)
        self.assertEqual(result['error_category'], 'invalid_format')

    def test_partial_credit_is_zero_on_wrong(self):
        result = check_fsm(self._moore_spec(), '0000')
        self.assertEqual(result['partial_credit'], 0.0)

    def test_partial_credit_is_one_on_correct(self):
        result = check_fsm(self._moore_spec(), '0001')
        self.assertEqual(result['partial_credit'], 1.0)


class FsmValidationTests(unittest.TestCase):
    def test_bad_machine_type(self):
        with self.assertRaises(ValueError):
            fsm_trace('nfa', ['A'], {'A': {'0': 'A', '1': 'A'}}, 'A', [0], {'A': '0'})

    def test_bad_initial_state(self):
        with self.assertRaises(ValueError):
            fsm_trace('moore', ['A'], {'A': {'0': 'A', '1': 'A'}}, 'Z', [0], {'A': '0'})

    def test_bad_input_bit(self):
        with self.assertRaises(ValueError):
            fsm_trace('moore', ['A'], {'A': {'0': 'A', '1': 'A'}}, 'A', [2], {'A': '0'})

    def test_bad_transition_target(self):
        with self.assertRaises(ValueError):
            fsm_trace('moore', ['A'], {'A': {'0': 'Z', '1': 'A'}}, 'A', [0], {'A': '0'})

    def test_missing_output_map_key_moore(self):
        with self.assertRaises(ValueError):
            fsm_trace('moore', ['A', 'B'], {'A': {'0': 'B', '1': 'A'}, 'B': {'0': 'A', '1': 'B'}},
                      'A', [0], {'A': '0'})

    def test_bad_machine_type_implication(self):
        with self.assertRaises(ValueError):
            fsm_implication('nfa', ['A', 'B'], {'A': {'0': 'B', '1': 'A'}, 'B': {'0': 'A', '1': 'B'}},
                            {'A': '0', 'B': '1'})


if __name__ == '__main__':
    unittest.main()
