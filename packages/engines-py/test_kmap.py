"""Tests for the kmap domain."""
import unittest

from kmap import check_kmap, kmap_trace
from steptrace import validate_trace
from vectorcheck import run_vectors


class KmapTests(unittest.TestCase):
    def test_shared_vectors(self):
        """Test that shared vectors pass."""
        run_vectors(self, 'kmap',
                    lambda i: kmap_trace(i['minterms'], i['dontcares'], i['variables'], i.get('form', 'sop')))

    def test_property_minimized_matches_truth_table(self):
        """For every result, evaluate on all inputs and check against minterms."""
        for n_vars in (2, 3, 4):
            # Generate a few random cases per variable count
            for minterms in ([0, 1], [1, 2], list(range(1 << n_vars)), []):
                trace = kmap_trace(minterms, [], n_vars, 'sop')
                expr = trace['steps'][-1]['state']['expression']
                for m in range(1 << n_vars):
                    expected = 1 if m in minterms else 0
                    got = self._eval_sop(expr, n_vars, m)
                    self.assertEqual(got, expected, f'{n_vars}-var minterms={minterms}, m={m}')

    def test_input_validation(self):
        """Test that invalid inputs are rejected."""
        # Overlapping minterms and dontcares
        with self.assertRaises(ValueError):
            kmap_trace([1, 2], [2, 3], 2, 'sop')

        # Out-of-range minterm
        with self.assertRaises(ValueError):
            kmap_trace([16], [], 4, 'sop')

        # Bad variables count
        with self.assertRaises(ValueError):
            kmap_trace([0], [], 1, 'sop')
        with self.assertRaises(ValueError):
            kmap_trace([0], [], 5, 'sop')

        # Bad form
        with self.assertRaises(ValueError):
            kmap_trace([0], [], 2, 'dnf')

        # Non-integer minterm
        with self.assertRaises(ValueError):
            kmap_trace(['a'], [], 2, 'sop')

        # Non-list minterms
        with self.assertRaises(ValueError):
            kmap_trace(1, [], 2, 'sop')

    def test_checker_group_errors(self):
        """Test each error_category of check_kmap."""
        # group_not_power_of_two: group size 3
        result = check_kmap({'minterms': [0, 1, 2], 'dontcares': [], 'variables': 2, 'form': 'sop', 'groups': [[0, 1, 2]]}, None)
        self.assertFalse(result['correct'])
        self.assertEqual(result['error_category'], 'group_not_power_of_two')

        # group_not_rectangle: 2-var, groups [0, 3] (diagonal, not a valid rectangle)
        result = check_kmap({'minterms': [0, 1, 2, 3], 'dontcares': [], 'variables': 2, 'form': 'sop', 'groups': [[0, 3]]}, None)
        self.assertFalse(result['correct'])
        self.assertEqual(result['error_category'], 'group_not_rectangle')

        # group_contains_zero: SOP group includes a 0 cell (size 2 so not a size error)
        result = check_kmap({'minterms': [0, 1], 'dontcares': [], 'variables': 2, 'form': 'sop', 'groups': [[0, 2]]}, None)
        self.assertFalse(result['correct'])
        self.assertEqual(result['error_category'], 'group_contains_zero')

        # group_contains_dc_only: group covers only dontcares
        result = check_kmap({'minterms': [0], 'dontcares': [1, 3], 'variables': 2, 'form': 'sop', 'groups': [[0], [1, 3]]}, None)
        self.assertFalse(result['correct'])
        self.assertEqual(result['error_category'], 'group_contains_dc_only')

        # coverage_incomplete: not all 1s covered
        result = check_kmap({'minterms': [0, 1, 2], 'dontcares': [], 'variables': 2, 'form': 'sop', 'groups': [[0, 1]]}, None)
        self.assertFalse(result['correct'])
        self.assertEqual(result['error_category'], 'coverage_incomplete')

        # not_minimal: redundant groups
        result = check_kmap({'minterms': [0, 1], 'dontcares': [], 'variables': 2, 'form': 'sop', 'groups': [[0], [1]]}, None)
        self.assertFalse(result['correct'])
        self.assertEqual(result['error_category'], 'not_minimal')

        # Correct cover
        result = check_kmap({'minterms': [0, 1], 'dontcares': [], 'variables': 2, 'form': 'sop', 'groups': [[0, 1]]}, None)
        self.assertTrue(result['correct'])

    def test_trace_structure(self):
        """Test that traces satisfy the contract."""
        trace = kmap_trace([0, 1, 3, 5, 7], [2], 3, 'sop')
        validate_trace(trace)
        self.assertEqual(trace['domain'], 'kmap')
        self.assertGreater(len(trace['steps']), 0)
        # Step 0 is setup
        self.assertEqual(trace['steps'][0]['explanation_key'], 'kmap.setup')
        self.assertEqual(trace['steps'][0]['changed'], [])
        # Last step is result
        self.assertEqual(trace['steps'][-1]['explanation_key'], 'kmap.result')
        self.assertIn('expression', trace['steps'][-1]['state'])

    def test_pos_form(self):
        """Test POS form generation."""
        # 3-var POS: minterms 0,1,2,4 -> zeros at 3,5,6,7
        trace = kmap_trace([0, 1, 2, 4], [], 3, 'pos')
        validate_trace(trace)
        self.assertEqual(trace['steps'][0]['state']['form'], 'pos')
        expr = trace['steps'][-1]['state']['expression']
        # Should be a POS expression with parentheses
        self.assertIn('(', expr)
        self.assertIn('+', expr)

    def test_tautology_and_contradiction(self):
        """Test edge cases: all 1s and all 0s."""
        # Tautology (SOP)
        trace = kmap_trace(list(range(16)), [], 4, 'sop')
        validate_trace(trace)
        expr = trace['steps'][-1]['state']['expression']
        self.assertEqual(expr, '1')

        # Contradiction (SOP)
        trace = kmap_trace([], [], 4, 'sop')
        validate_trace(trace)
        expr = trace['steps'][-1]['state']['expression']
        self.assertEqual(expr, '0')

    def _eval_sop(self, expr, n_vars, minterm):
        """Evaluate a SOP expression for a given minterm."""
        if expr == '1':
            return 1
        if expr == '0':
            return 0
        var_names = ['A', 'B', 'C', 'D']
        bits = format(minterm, f'0{n_vars}b')
        asgn = {var_names[i]: int(bits[i]) for i in range(n_vars)}

        for term in expr.split(' + '):
            v, i = 1, 0
            while i < len(term):
                var = term[i]
                if i + 1 < len(term) and term[i + 1] == "'":
                    v &= 1 - asgn[var]
                    i += 2
                else:
                    v &= asgn[var]
                    i += 1
            if v:
                return 1
        return 0
