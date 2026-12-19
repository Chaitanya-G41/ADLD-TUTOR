"""Tests for the cpu domain."""
import unittest

from cpu import assemble, cpu_trace, check_cpu, AssemblerError, OPCODES
from steptrace import validate_trace
from vectorcheck import run_vectors


class CpuVectorTests(unittest.TestCase):
    def test_shared_vectors(self):
        def make_trace(inp):
            return cpu_trace(
                inp['source'],
                inp.get('profile', 'A'),
                inp.get('or_enabled', False),
                inp.get('max_steps', 128),
                inp.get('initial_ram'),
            )
        run_vectors(self, 'cpu', make_trace)


class AssemblerTests(unittest.TestCase):
    def test_manual_operand_order_and_hex(self):
        trace = cpu_trace("MOV #e, R4\nMOV #2, R1\nSUB R4,R1,R6\nADD R6,R4,R7", "RVCE")
        validate_trace(trace)
        self.assertEqual(trace["steps"][-1]["state"]["regs"],
                         ["0", "2", "0", "0", "E", "0", "C", "A"])
        with self.assertRaises(AssemblerError):
            assemble("MOV #10, R0", "RVCE")


    def test_movi_encodes_rd_and_immediate(self):
        words = assemble('MOVI R3, 5')
        self.assertEqual(len(words), 1)
        word = words[0]
        opcode = (word >> 12) & 0xF
        rd     = (word >> 9)  & 0x7
        imm4   = (word >> 2)  & 0xF
        self.assertEqual(opcode, OPCODES['MOVI'])
        self.assertEqual(rd,   3)
        self.assertEqual(imm4, 5)

    def test_add_encodes_all_three_regs(self):
        words = assemble('ADD R1, R2, R3')
        word  = words[0]
        self.assertEqual((word >> 12) & 0xF, OPCODES['ADD'])
        self.assertEqual((word >> 9)  & 0x7, 1)
        self.assertEqual((word >> 6)  & 0x7, 2)
        self.assertEqual((word >> 3)  & 0x7, 3)

    def test_halt_produces_halt_opcode(self):
        words = assemble('HALT')
        self.assertEqual((words[0] >> 12) & 0xF, OPCODES['HALT'])

    def test_labels_resolve_correctly(self):
        src = 'MOVI R0, 1\nloop:\nADD R0, R0, R0\nBRANCH loop'
        words = assemble(src, profile='B')
        # BRANCH should encode address 1 (index of loop label)
        branch_word = words[2]
        self.assertEqual((branch_word >> 12) & 0xF, OPCODES['BRANCH'])
        self.assertEqual(branch_word & 0xFF, 1)

    def test_profile_a_rejects_load(self):
        with self.assertRaises(AssemblerError):
            assemble('LOAD R0, 0', profile='A')

    def test_profile_b_accepts_load(self):
        words = assemble('LOAD R0, 5', profile='B')
        self.assertEqual((words[0] >> 12) & 0xF, OPCODES['LOAD'])

    def test_or_disabled_by_default(self):
        with self.assertRaises(AssemblerError):
            assemble('OR R0, R1, R2', profile='A', or_enabled=False)

    def test_or_enabled_flag(self):
        words = assemble('OR R0, R1, R2', profile='A', or_enabled=True)
        self.assertEqual((words[0] >> 12) & 0xF, OPCODES['OR'])

    def test_imm_out_of_range_raises(self):
        with self.assertRaises(AssemblerError):
            assemble('MOVI R0, 16')  # 4-bit max is 15

    def test_comment_ignored(self):
        words = assemble('MOVI R0, 7  # load 7')
        self.assertEqual(len(words), 1)

    def test_too_many_instructions_raises(self):
        src = '\n'.join(['MOVI R0, 1'] * 257)
        with self.assertRaises(AssemblerError):
            assemble(src)

    def test_branchc_encodes_condition(self):
        # BRANCHC ZERO, 10
        words = assemble('BRANCHC ZERO, 10', profile='B')
        word = words[0]
        self.assertEqual((word >> 12) & 0xF, OPCODES['BRANCHC'])
        self.assertEqual((word >> 9)  & 0x7, 0)   # ZERO = 0
        self.assertEqual(word & 0xFF, 10)


class CpuExecutionTests(unittest.TestCase):
    def _run(self, src, profile='A', or_enabled=False, initial_ram=None):
        t = cpu_trace(src, profile, or_enabled, initial_ram=initial_ram)
        validate_trace(t)
        return t

    def _final(self, src, **kw):
        return self._run(src, **kw)['steps'][-1]['state']

    def test_movi_then_halt(self):
        f = self._final('MOVI R3, 9\nHALT')
        self.assertEqual(int(f['regs'][3], 16), 9)

    def test_add_wraps_4bit(self):
        src = 'MOVI R0, 15\nMOVI R1, 2\nADD R2, R0, R1\nHALT'
        f = self._final(src)
        # 15 + 2 = 17 → 1 (mod 16), carry set
        self.assertEqual(int(f['regs'][2], 16), 1)
        self.assertTrue(f['carry'])

    def test_sub_basic(self):
        f = self._final('MOVI R0, 7\nMOVI R1, 3\nSUB R2, R0, R1\nHALT')
        self.assertEqual(int(f['regs'][2], 16), 4)

    def test_and_operation(self):
        f = self._final('MOVI R0, 12\nMOVI R1, 10\nAND R2, R0, R1\nHALT')
        # 1100 & 1010 = 1000 = 8
        self.assertEqual(int(f['regs'][2], 16), 8)

    def test_xor_operation(self):
        f = self._final('MOVI R0, 12\nMOVI R1, 10\nXOR R2, R0, R1\nHALT')
        # 1100 ^ 1010 = 0110 = 6
        self.assertEqual(int(f['regs'][2], 16), 6)

    def test_not_operation(self):
        f = self._final('MOVI R0, 5\nNOT R1, R0\nHALT')
        # ~0101 & 0xF = 1010 = 10
        self.assertEqual(int(f['regs'][1], 16), 10)

    def test_mov_copies_register(self):
        f = self._final('MOVI R0, 7\nMOV R3, R0\nHALT')
        self.assertEqual(int(f['regs'][3], 16), 7)

    def test_zero_flag_set_on_xor_self(self):
        f = self._final('MOVI R0, 5\nXOR R1, R0, R0\nHALT')
        self.assertEqual(int(f['regs'][1], 16), 0)
        self.assertTrue(f['zero'])

    def test_load_store_roundtrip(self):
        src = 'MOVI R0, 11\nSTORE R0, 50\nMOVI R0, 0\nLOAD R1, 50\nHALT'
        f = self._final(src, profile='B')
        self.assertEqual(int(f['regs'][1], 16), 11)
        self.assertEqual(int(f['ram'][50], 16), 11)

    def test_branch_unconditional(self):
        # Jump over a clobbering instruction
        src = 'BRANCH 2\nMOVI R0, 15\nMOVI R0, 7\nHALT'
        f = self._final(src, profile='B')
        # Should execute MOVI R0,7 (at address 2), not MOVI R0,15 (at address 1)
        self.assertEqual(int(f['regs'][0], 16), 7)

    def test_branchc_zero_taken(self):
        # XOR R0 with itself → zero; branch on ZERO to address 3 (MOVI R1,5)
        src = 'MOVI R0, 3\nXOR R0, R0, R0\nBRANCHC ZERO, 3\nMOVI R1, 5\nHALT'
        f = self._final(src, profile='B')
        self.assertEqual(int(f['regs'][1], 16), 5)

    def test_branchc_zero_not_taken(self):
        src = 'MOVI R0, 3\nBRANCHC ZERO, 3\nMOVI R1, 2\nHALT'
        f = self._final(src, profile='B')
        # R0=3 (non-zero) → branch NOT taken → MOVI R1,2 executes
        self.assertEqual(int(f['regs'][1], 16), 2)

    def test_or_with_flag(self):
        f = self._final('MOVI R0, 5\nMOVI R1, 10\nOR R2, R0, R1\nHALT',
                        or_enabled=True)
        # 0101 | 1010 = 1111 = 15
        self.assertEqual(int(f['regs'][2], 16), 15)

    def test_initial_ram_preloaded(self):
        ram = [0] * 256
        ram[10] = 7
        f = self._final('LOAD R0, 10\nHALT', profile='B', initial_ram=ram)
        self.assertEqual(int(f['regs'][0], 16), 7)

    def test_halt_stops_execution(self):
        t = self._run('HALT\nMOVI R0, 15')
        final = t['steps'][-1]['state']
        self.assertEqual(int(final['regs'][0], 16), 0)

    def test_step_indices_contiguous(self):
        t = self._run('MOVI R0, 1\nHALT')
        for i, step in enumerate(t['steps']):
            self.assertEqual(step['index'], i)

    def test_fetch_decode_execute_triple(self):
        t = self._run('MOVI R0, 1\nHALT')
        keys = [s['explanation_key'] for s in t['steps']]
        self.assertIn('cpu.fetch',   keys)
        self.assertIn('cpu.decode',  keys)
        self.assertIn('cpu.execute.movi', keys)
        self.assertIn('cpu.halt',    keys)

    def test_max_steps_enforced(self):
        # Infinite loop stopped by max_steps
        src = 'loop:\nMOVI R0, 1\nBRANCH loop'
        t = cpu_trace(src, profile='B', max_steps=5)
        self.assertLessEqual(len(t['steps']), 5 * 3 + 2)

    def test_invalid_profile_raises(self):
        with self.assertRaises(ValueError):
            cpu_trace('HALT', profile='C')


class CpuCheckerTests(unittest.TestCase):
    def test_correct_registers(self):
        spec = {'source': 'MOVI R0, 7\nHALT', 'profile': 'A'}
        result = check_cpu(spec, {'R0': '7'})
        self.assertTrue(result['correct'])

    def test_wrong_register(self):
        spec = {'source': 'MOVI R0, 7\nHALT', 'profile': 'A'}
        result = check_cpu(spec, {'R0': '5'})
        self.assertFalse(result['correct'])
        self.assertEqual(result['error_category'], 'wrong_register')

    def test_invalid_format(self):
        spec = {'source': 'HALT', 'profile': 'A'}
        self.assertEqual(check_cpu(spec, 'bad')['error_category'], 'invalid_format')

    def test_ram_check(self):
        spec = {
            'source': 'MOVI R0, 11\nSTORE R0, 50\nHALT',
            'profile': 'B',
            'check': 'ram',
        }
        result = check_cpu(spec, {'50': 'B'})
        self.assertTrue(result['correct'])

    def test_wrong_ram(self):
        spec = {
            'source': 'MOVI R0, 11\nSTORE R0, 50\nHALT',
            'profile': 'B',
            'check': 'ram',
        }
        result = check_cpu(spec, {'50': '5'})
        self.assertFalse(result['correct'])
        self.assertEqual(result['error_category'], 'wrong_ram')


if __name__ == '__main__':
    unittest.main()
