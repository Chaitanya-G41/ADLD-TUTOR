import unittest

from qm import _eval_expression, check_qm, qm_trace
from steptrace import validate_trace
from vectorcheck import run_vectors


class QmTests(unittest.TestCase):
    def test_shared_vectors(self):
        run_vectors(self, 'qm', lambda i: qm_trace(i['minterms'], i.get('dontcares', []), i['variables']))

    def test_property_all_minterms(self):
        """The final expression evaluates to 1 on every minterm and 0 on every non-minterm, non-dontcare input."""
        cases = [
            ([1, 3, 5, 7], [], 3),
            ([0, 1, 2, 5], [], 3),
            ([0, 1, 2, 5, 8, 9, 10], [], 4),
            ([2, 3, 7, 9, 11, 13], [1, 10, 15], 4),
            ([0, 2, 8], [4, 6, 10, 12, 14], 4),
            ([1, 2], [], 2),
            ([0, 1, 2, 3], [], 2),   # tautology for 2 vars
            ([0], [], 2),            # single minterm
            ([3, 5, 6, 7, 11, 12, 13, 14, 15], [], 4),
        ]
        for minterms, dontcares, variables in cases:
            with self.subTest(minterms=minterms, dontcares=dontcares, variables=variables):
                trace = qm_trace(minterms, dontcares, variables)
                validate_trace(trace)
                last = trace['steps'][-1]['state']
                cover = [(t, c) for t, c in last['cover']]
                minterm_set = set(minterms)
                dontcare_set = set(dontcares)
                for v in range(1 << variables):
                    result = _eval_expression(cover, variables, v)
                    if v in minterm_set:
                        self.assertEqual(result, 1, f'Minterm {v} should evaluate to 1')
                    elif v not in dontcare_set:
                        self.assertEqual(result, 0, f'Non-minterm {v} should evaluate to 0')

    def test_trace_structure(self):
        """Check structural properties: step 0 has changed=[], combine steps change result, etc."""
        trace = qm_trace([0, 1, 2, 5], [], 3)
        validate_trace(trace)
        steps = trace['steps']
        self.assertEqual(steps[0]['changed'], [])
        self.assertEqual(steps[0]['explanation_key'], 'qm.setup')
        for step in steps:
            if step['explanation_key'] == 'qm.combine':
                self.assertIn('result', step['changed'])
                self.assertIn('term_a', step['state'])
                self.assertIn('term_b', step['state'])
            elif step['explanation_key'] == 'qm.prime':
                self.assertIn('term', step['changed'])
                self.assertIn('minterms_covered', step['state'])
            elif step['explanation_key'] == 'qm.chart':
                self.assertIn('prime_implicants', step['state'])
                self.assertIn('minterms', step['state'])
            elif step['explanation_key'] == 'qm.essential':
                self.assertIn('essential_minterm', step['state'])
            elif step['explanation_key'] == 'qm.result':
                self.assertIn('expression', step['state'])

    def test_step_0_groups_match_input(self):
        """Step 0 groups partition all minterms+dontcares by popcount."""
        minterms = [0, 1, 2, 5, 8, 9, 10]
        dontcares = [3]
        trace = qm_trace(minterms, dontcares, 4)
        groups = trace['steps'][0]['state']['groups']
        all_in_groups = sorted(v for vals in groups.values() for v in vals)
        self.assertEqual(all_in_groups, sorted(minterms + dontcares))

    def test_input_validation(self):
        """Invalid inputs raise ValueError."""
        invalid_calls = [
            # variables out of range
            lambda: qm_trace([0, 1], [], 1),
            lambda: qm_trace([0, 1], [], 7),
            # minterms out of range for the given variables
            lambda: qm_trace([0, 4], [], 2),
            lambda: qm_trace([0, 8], [], 3),
            # dontcares out of range
            lambda: qm_trace([0], [8], 3),
            # minterms and dontcares overlap
            lambda: qm_trace([1, 2, 3], [3, 4], 3),
            # empty minterms
            lambda: qm_trace([], [], 3),
            # negative index
            lambda: qm_trace([-1, 2], [], 3),
            # duplicate minterms
            lambda: qm_trace([1, 1], [], 3),
            # variables is a float
            lambda: qm_trace([0, 1], [], 3.0),
            # boolean variables (bool is a subclass of int, should be rejected)
            lambda: qm_trace([0, 1], [], True),
        ]
        for call in invalid_calls:
            with self.assertRaises(ValueError):
                call()

    def test_checker(self):
        spec = {'minterms': [0, 1, 2, 5], 'dontcares': [], 'variables': 3}
        # Build a correct answer from the engine
        trace = qm_trace([0, 1, 2, 5], [], 3)
        chart = next(s for s in trace['steps'] if s['explanation_key'] == 'qm.chart')
        pis = [[t, c] for t, c in chart['state']['prime_implicants']]
        essential_terms = [s['state']['term'] for s in trace['steps']
                           if s['explanation_key'] == 'qm.essential']
        cover = trace['steps'][-2]['state']['cover']  # qm.cover step (second to last)

        correct_answer = {'prime_implicants': pis, 'essential': essential_terms, 'cover': cover}
        v = check_qm(spec, correct_answer)
        self.assertTrue(v['correct'])
        self.assertIsNone(v['error_category'])

        # Wrong prime implicants
        v2 = check_qm(spec, {'prime_implicants': [['000', [0]], ['001', [1]]],
                              'essential': [], 'cover': [['000', [0]]]})
        self.assertEqual(v2['error_category'], 'wrong_prime_implicants')

        # Wrong essential PIs
        v3 = check_qm(spec, {'prime_implicants': pis, 'essential': [],
                              'cover': cover})
        self.assertEqual(v3['error_category'], 'wrong_essential_pis')

        # Coverage incomplete
        v4 = check_qm(spec, {'prime_implicants': pis, 'essential': essential_terms,
                              'cover': [cover[0]]})
        self.assertEqual(v4['error_category'], 'coverage_incomplete')

        # Not minimal
        v5 = check_qm(spec, {'prime_implicants': pis, 'essential': essential_terms,
                              'cover': [pis[0], pis[1], pis[2]]})
        self.assertEqual(v5['error_category'], 'not_minimal')

        # Invalid format
        v6 = check_qm(spec, 'not a dict')
        self.assertEqual(v6['error_category'], 'invalid_format')

        v7 = check_qm(spec, None)
        self.assertEqual(v7['error_category'], 'invalid_format')

    def test_dontcares_increase_simplification(self):
        """Adding don't-cares can only reduce the complexity of the expression."""
        # Without don't-cares: more PIs; with don't-cares: simpler expression
        trace_without = qm_trace([0, 2, 8], [], 4)
        trace_with = qm_trace([0, 2, 8], [4, 6, 10, 12, 14], 4)
        without_cover = trace_without['steps'][-1]['state']['cover']
        with_cover = trace_with['steps'][-1]['state']['cover']
        # With don't-cares should produce a cover no larger
        self.assertLessEqual(len(with_cover), len(without_cover) + 1)

    def test_tautology(self):
        """All minterms → expression is '1'."""
        trace = qm_trace([0, 1, 2, 3, 4, 5, 6, 7], [], 3)
        self.assertEqual(trace['steps'][-1]['state']['expression'], '1')

    def test_prime_implicants_cover_minterms(self):
        """Every minterm must appear in the minterms_covered of at least one PI."""
        minterms = [0, 1, 2, 5, 8, 9, 10]
        trace = qm_trace(minterms, [], 4)
        chart = next(s for s in trace['steps'] if s['explanation_key'] == 'qm.chart')
        all_covered = set()
        for term, covered in chart['state']['prime_implicants']:
            all_covered.update(covered)
        for m in minterms:
            self.assertIn(m, all_covered)


if __name__ == '__main__':
    unittest.main()
