import json
import unittest
from pathlib import Path

from register import register_trace
from steptrace import validate_trace

VECTORS = Path(__file__).parents[1] / 'step-trace/register-vectors.json'


class RegisterTests(unittest.TestCase):
    def test_shared_vectors(self):
        for v in json.loads(VECTORS.read_text()):
            trace = register_trace(v['value'], v['mode'], v['cycles'], v.get('direction', 'right'))
            validate_trace(trace)
            self.assertEqual([s['state']['Q'] for s in trace['steps']], v['expected'])

    def test_ring_cycle(self):
        self.assertEqual([s['state']['Q'] for s in register_trace(8, 'ring', 4)['steps']],
                         ['1000', '0100', '0010', '0001', '1000'])

    def test_johnson_returns_to_start_after_eight_clocks(self):
        self.assertEqual(register_trace(0, 'johnson', 8)['steps'][-1]['state']['Q'], '0000')

    def test_invalid_input(self):
        with self.assertRaises(ValueError):
            register_trace(0, 'bad')
        with self.assertRaises(ValueError):
            register_trace(16, 'ring')
        with self.assertRaises(ValueError):
            register_trace(0, 'ring', direction='up')


if __name__ == '__main__':
    unittest.main()
