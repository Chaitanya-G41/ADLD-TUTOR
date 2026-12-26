import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'packages/engines-py'))
import unittest
from content import Question, public_question


class ContentTests(unittest.TestCase):
    def question(self, **changes):
        data = dict(id='U2-TEST', topic='test fixture', stem='Fixture only', kind='binary',
                    expected='01', difficulty=1, co='CO2', hints=['a', 'b', 'c', 'd'])
        return Question(**(data | changes))

    def test_public_has_no_answers(self):
        public = public_question(self.question())
        self.assertNotIn('expected', public)
        self.assertNotIn('hints', public)

    def test_public_true_false_exposes_choices_without_expected(self):
        q = self.question(kind='choice', expected='True')
        public = public_question(q)
        self.assertEqual(public['choices'], ['True', 'False'])
        self.assertNotIn('expected', public)
        self.assertNotIn('hints', public)

    def test_invalid_answer_rejected(self):
        with self.assertRaises(ValueError):
            self.question(expected='123')

    def test_missing_hint_rejected(self):
        with self.assertRaises(ValueError):
            self.question(hints=['a', 'b', 'c', ''])
