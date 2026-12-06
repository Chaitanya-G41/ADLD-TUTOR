import copy
import unittest

from register import register_trace
from steptrace import validate_trace


def good_trace():
    return {
        'version': 1,
        'steps': [
            {'index': 0, 'label': 'Start', 'state': {'Q': '0001'}, 'changed': [], 'explanation_key': 'demo.start'},
            {'index': 1, 'label': 'Clock 1', 'state': {'Q': '0010'}, 'changed': ['Q'], 'explanation_key': 'demo.shift'},
        ],
    }


class TraceContractTests(unittest.TestCase):
    def test_accepts_a_valid_trace(self):
        trace = good_trace()
        self.assertIs(validate_trace(trace), trace)

    def test_register_engine_produces_valid_traces(self):
        for mode in ('ring', 'johnson', 'left', 'right', 'hold'):
            for direction in ('right', 'left'):
                validate_trace(register_trace(5, mode, 8, direction))

    def rejects(self, mutate, fragment):
        trace = good_trace()
        mutate(trace)
        with self.assertRaises(ValueError) as caught:
            validate_trace(trace)
        self.assertIn(fragment, str(caught.exception))

    def test_rejects_bad_traces(self):
        self.rejects(lambda t: t.update(version=2), 'version')
        self.rejects(lambda t: t.update(steps=[]), 'at least one step')
        self.rejects(lambda t: t.update(extra=1), 'Trace keys')
        self.rejects(lambda t: t.update(domain='Bad Name'), 'domain')
        self.rejects(lambda t: t['steps'][1].update(index=5), 'index')
        self.rejects(lambda t: t['steps'][1].update(label='  '), 'label')
        self.rejects(lambda t: t['steps'][1].update(state={}), 'state')
        self.rejects(lambda t: t['steps'][1].update(state={'Q': {1, 2}}), 'plain JSON')
        self.rejects(lambda t: t['steps'][1].update(state={'Q': float('nan')}), 'plain JSON')
        self.rejects(lambda t: t['steps'][1].update(changed=['Z']), 'not in state')
        self.rejects(lambda t: t['steps'][0].update(changed=['Q']), 'starting state')
        self.rejects(lambda t: t['steps'][1].update(explanation_key='NoDots'), 'explanation_key')
        self.rejects(lambda t: t['steps'][1].update(note=3), 'note')
        self.rejects(lambda t: t['steps'][1].update(color='red'), 'unexpected keys')

    def test_validation_does_not_mutate(self):
        trace = good_trace()
        before = copy.deepcopy(trace)
        validate_trace(trace)
        self.assertEqual(trace, before)


if __name__ == '__main__':
    unittest.main()
