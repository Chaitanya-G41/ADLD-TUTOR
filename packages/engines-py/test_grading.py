import unittest
from grading import grade


class GradingTests(unittest.TestCase):
    def test_binary_normalization(self):
        self.assertTrue(grade('binary', '101', '0b 0001 01')['correct'])

    def test_reject_invalid_digits(self):
        self.assertEqual(grade('binary', '1', '2')['error_category'], 'invalid_format')

    def test_nonfinite(self):
        self.assertFalse(grade('numeric', '1', 'NaN')['correct'])

    def test_extra_trace_states(self):
        result = grade('trace', ['00', '01'], ['00', '01', '10'])
        self.assertFalse(result['correct'])
        self.assertEqual(result['first_wrong_position'], 2)
        self.assertAlmostEqual(result['partial_credit'], 2 / 3)

    def test_numeric(self):
        self.assertTrue(grade('numeric', '1', '1.00')['correct'])

    def test_choice_case_is_significant(self):
        self.assertFalse(grade('choice', 'A', 'a')['correct'])
