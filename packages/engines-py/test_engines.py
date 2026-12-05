import unittest
from engines import register_trace, signed_add

class EngineTests(unittest.TestCase):
    def test_ring_cycle(self):
        self.assertEqual([s['state']['Q'] for s in register_trace(1, 'ring', 4)['steps']], ['0001','0010','0100','1000','0001'])
    def test_johnson_cycle(self):
        self.assertEqual(register_trace(0, 'johnson', 8)['steps'][-1]['state']['Q'], '0000')
    def test_overflow(self):
        self.assertEqual(signed_add(7, 1), {'bits':'1000','overflow':True})
    def test_invalid_mode(self):
        with self.assertRaises(ValueError): register_trace(0, 'bad')

if __name__ == '__main__': unittest.main()
