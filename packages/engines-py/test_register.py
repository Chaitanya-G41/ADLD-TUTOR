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

    def test_siso_and_sipo(self):
        trace = register_trace(0, 'sipo', 4, 'right', serial_in='1011')
        validate_trace(trace)
        self.assertEqual([s['state']['Q'] for s in trace['steps']], ['0000', '1000', '0100', '1010', '1101'])

        siso = register_trace(0, 'siso', 5, 'right', serial_in='1011')
        validate_trace(siso)
        self.assertEqual([s['state']['serial_out'] for s in siso['steps'][1:]], ['0', '0', '0', '0', '1'])

    def test_piso_and_pipo(self):
        piso = register_trace(0b1011, 'piso', 4, 'right')
        validate_trace(piso)
        self.assertEqual([s['state']['serial_out'] for s in piso['steps'][1:]], ['1', '1', '0', '1'])

        pipo = register_trace(0b1101, 'pipo', 2, 'right')
        validate_trace(pipo)
        self.assertEqual([s['state']['Q'] for s in pipo['steps']], ['1101', '1101', '1101'])

    def test_universal_register(self):
        ops = [
            {'op': 'load', 'data': 0b1010},
            {'op': 'hold'},
            {'op': 'right', 'serial_in': 1},
            {'op': 'left', 'serial_in': 0},
        ]
        trace = register_trace(0, 'universal', 4, 'right', operations=ops)
        validate_trace(trace)
        self.assertEqual([s['state']['Q'] for s in trace['steps']], ['0000', '1010', '1010', '1101', '1010'])

    def test_invalid_input(self):
        with self.assertRaises(ValueError):
            register_trace(0, 'bad')
        with self.assertRaises(ValueError):
            register_trace(16, 'ring')
        with self.assertRaises(ValueError):
            register_trace(0, 'ring', direction='up')


if __name__ == '__main__':
    unittest.main()
