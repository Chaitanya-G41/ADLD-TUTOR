"""Domain: cpu. 4-bit Harvard-architecture CPU stepper and assembler.

Spec (from content/seed/isa-profiles.json and ADLD Implementation Plan section 6.6):
  - 4-bit data, 16-bit instructions, registers R0-R7
  - Harvard architecture: ROM 1024x16 (instructions), RAM 256x4 (data)
  - Multiple-bus datapath: buses A, B, C
  - PC: 256 locations (8-bit)
  - Profile A instructions: MOV, ADD, SUB, AND, XOR, NOT, MOVI, HALT
  - Profile B adds: LOAD, STORE, BRANCH, BRANCHC (branch on condition)
  - OR is an optional flag per the ISA profile

Instruction encoding (one possible encoding -- labelled as such in the simulator):
  Bits [15:12]  opcode (4 bits)
  Bits [11:9]   destination register Rd (3 bits)
  Bits [8:6]    source register Rs1 (3 bits)
  Bits [5:3]    source register Rs2 (3 bits)
  Bits [2:0]    extra field (immediate or unused)

  Opcodes:
    0000 MOV  Rd, Rs1          -- Rd = Rs1
    0001 ADD  Rd, Rs1, Rs2     -- Rd = Rs1 + Rs2 (4-bit, wraps)
    0010 SUB  Rd, Rs1, Rs2     -- Rd = Rs1 - Rs2 (4-bit, wraps)
    0011 AND  Rd, Rs1, Rs2     -- Rd = Rs1 & Rs2
    0100 XOR  Rd, Rs1, Rs2     -- Rd = Rs1 ^ Rs2
    0101 NOT  Rd, Rs1          -- Rd = ~Rs1 & 0xF
    0110 OR   Rd, Rs1, Rs2     -- Rd = Rs1 | Rs2 (optional)
    0111 MOVI Rd, imm4         -- Rd = imm4 (bits [5:2])
    1000 LOAD  Rd, addr        -- Rd = RAM[addr & 0xFF]
    1001 STORE Rs1, addr       -- RAM[addr & 0xFF] = Rs1
    1010 BRANCH addr           -- PC = addr
    1011 BRANCHC cond, addr    -- if condition: PC = addr
    1111 HALT                  -- stop execution

  Condition codes for BRANCHC (bits [11:9]):
    000 ZERO    -- branch if last ALU result was 0
    001 NONZERO -- branch if last ALU result was non-zero
    010 CARRY   -- branch if last ADD produced a carry

explanation_keys emitted:
  cpu.fetch          PC read, instruction fetched from ROM
  cpu.decode         instruction decoded: opcode, registers, fields
  cpu.execute.alu    ALU operation (ADD, SUB, AND, XOR, NOT, OR, MOV)
  cpu.execute.movi   MOVI immediate load
  cpu.execute.load   LOAD from RAM
  cpu.execute.store  STORE to RAM
  cpu.execute.branch unconditional branch
  cpu.execute.branchc conditional branch (taken or not taken)
  cpu.halt           HALT instruction reached

error_category values from check_cpu:
  wrong_register   final register value does not match reference
  wrong_ram        final RAM cell does not match reference
  invalid_format   answer cannot be parsed
"""
import re

from grading import verdict as _verdict
from steptrace import validate_trace

# ---------------------------------------------------------------------------
# ISA definition
# ---------------------------------------------------------------------------

OPCODES = {
    'MOV':     0b0000,
    'ADD':     0b0001,
    'SUB':     0b0010,
    'AND':     0b0011,
    'XOR':     0b0100,
    'NOT':     0b0101,
    'OR':      0b0110,
    'MOVI':    0b0111,
    'LOAD':    0b1000,
    'STORE':   0b1001,
    'BRANCH':  0b1010,
    'BRANCHC': 0b1011,
    'HALT':    0b1111,
}
OPCODE_TO_NAME = {v: k for k, v in OPCODES.items()}

PROFILE_A = frozenset(['MOV', 'ADD', 'SUB', 'AND', 'XOR', 'NOT', 'MOVI', 'HALT'])
PROFILE_B_EXTRA = frozenset(['LOAD', 'STORE', 'BRANCH', 'BRANCHC'])

CONDITION_CODES = {'ZERO': 0, 'NONZERO': 1, 'CARRY': 2}
CONDITION_NAMES = {v: k for k, v in CONDITION_CODES.items()}

DATA_MASK  = 0xF
ADDR_MASK  = 0xFF
PC_MASK    = 0xFF
INSTR_MASK = 0xFFFF


# ---------------------------------------------------------------------------
# CPU state
# ---------------------------------------------------------------------------

class _CpuState:
    __slots__ = ('regs', 'ram', 'pc', 'zero', 'carry', 'halted')

    def __init__(self):
        self.regs   = [0] * 8
        self.ram    = [0] * 256
        self.pc     = 0
        self.zero   = False
        self.carry  = False
        self.halted = False

    def copy(self):
        s = _CpuState()
        s.regs   = list(self.regs)
        s.ram    = list(self.ram)
        s.pc     = self.pc
        s.zero   = self.zero
        s.carry  = self.carry
        s.halted = self.halted
        return s


def _state_dict(s, instr=None, decode=None, bus_a=None, bus_b=None, bus_c=None):
    d = {
        'pc':    s.pc,
        'regs':  [format(r, '01X') for r in s.regs],
        'ram':   [format(v, '01X') for v in s.ram],
        'zero':  s.zero,
        'carry': s.carry,
        'halt':  s.halted,
        'display': format(s.regs[0] & 0xF, 'X'),
    }
    if instr is not None:
        d['instr']     = format(instr, '016b')
        d['instr_hex'] = format(instr, '04X')
    if decode:
        d['decode'] = decode
    if bus_a is not None:
        d['bus_a'] = format(bus_a, '01X')
    if bus_b is not None:
        d['bus_b'] = format(bus_b, '01X')
    if bus_c is not None:
        d['bus_c'] = format(bus_c, '01X')
    return d


def _decode_instr(instr):
    opcode = (instr >> 12) & 0xF
    rd     = (instr >> 9)  & 0x7
    rs1    = (instr >> 6)  & 0x7
    rs2    = (instr >> 3)  & 0x7
    imm4   = (instr >> 2)  & 0xF
    addr   = instr & 0xFF
    cond   = (instr >> 9)  & 0x7
    name   = OPCODE_TO_NAME.get(opcode, 'UNDEF_%s' % format(opcode, '04b'))
    return {
        'opcode': format(opcode, '04b'),
        'name':   name,
        'rd':     rd,
        'rs1':    rs1,
        'rs2':    rs2,
        'imm4':   imm4,
        'addr':   addr,
        'cond':   CONDITION_NAMES.get(cond, str(cond)),
    }


def _instr_text(decode, profile):
    name = decode['name']
    if profile == 'RVCE':
        if name == 'MOVI':
            return 'MOV #%X, R%d' % (decode['imm4'], decode['rd'])
        if name in ('MOV', 'NOT'):
            return '%s R%d, R%d' % (name, decode['rs1'], decode['rd'])
        if name in ('ADD', 'SUB', 'AND', 'XOR', 'OR'):
            return '%s R%d, R%d, R%d' % (name, decode['rs1'], decode['rs2'], decode['rd'])
    if name in ('ADD', 'SUB', 'AND', 'XOR', 'OR'):
        return '%s R%d, R%d, R%d' % (name, decode['rd'], decode['rs1'], decode['rs2'])
    if name in ('MOV', 'NOT'):
        return '%s R%d, R%d' % (name, decode['rd'], decode['rs1'])
    if name == 'MOVI':
        return 'MOVI R%d, %d' % (decode['rd'], decode['imm4'])
    if name == 'LOAD':
        return 'LOAD R%d, %d' % (decode['rd'], decode['addr'])
    if name == 'STORE':
        return 'STORE R%d, %d' % (decode['rs1'], decode['addr'])
    if name == 'BRANCH':
        return 'BRANCH %d' % decode['addr']
    if name == 'BRANCHC':
        return 'BRANCHC %s, %d' % (decode['cond'], decode['addr'])
    return name


# ---------------------------------------------------------------------------
# Assembler
# ---------------------------------------------------------------------------

class AssemblerError(ValueError):
    pass


def _parse_reg(tok):
    m = re.fullmatch(r'[Rr]([0-7])', tok.strip())
    if not m:
        raise AssemblerError('Expected register R0-R7, got %r' % tok)
    return int(m.group(1))


def _parse_imm(tok, bits):
    tok = tok.strip()
    try:
        v = int(tok, 16) if tok.startswith('0x') or tok.startswith('0X') else int(tok, 10)
    except ValueError:
        raise AssemblerError('Expected integer literal, got %r' % tok)
    limit = 1 << bits
    if not 0 <= v < limit:
        raise AssemblerError('Immediate %d out of range 0..%d for %d-bit field' % (v, limit - 1, bits))
    return v


def _resolve_label(tok, labels, lineno):
    tok = tok.strip()
    if tok in labels:
        return labels[tok]
    try:
        v = int(tok, 16) if tok.startswith('0x') or tok.startswith('0X') else int(tok, 10)
    except ValueError:
        raise AssemblerError('Line %d: undefined label %r' % (lineno, tok))
    if not 0 <= v <= 255:
        raise AssemblerError('Line %d: address %d out of range 0-255' % (lineno, v))
    return v


def assemble(source, profile='A', or_enabled=False):
    """Assemble source text into a list of 16-bit instruction words."""
    allowed = set(PROFILE_A)
    if profile == 'B':
        allowed |= PROFILE_B_EXTRA
    if or_enabled:
        allowed.add('OR')
    if profile not in ('A', 'B', 'RVCE'):
        raise AssemblerError("profile must be A, B or RVCE")

    lines = []
    labels = {}
    addr = 0
    for lineno, raw in enumerate(source.splitlines(), 1):
        if profile == 'RVCE':
            line = raw.split(';')[0].strip()
            line = re.sub(r'(?i)\bR\u00d8\b', 'R0', line)
        else:
            line = raw.split('#')[0].strip()
        if not line:
            continue
        if line.endswith(':'):
            label = line[:-1].strip()
            if not re.fullmatch(r'[A-Za-z_][A-Za-z0-9_]*', label):
                raise AssemblerError('Line %d: invalid label %r' % (lineno, label))
            labels[label] = addr
            continue
        lines.append((lineno, addr, line))
        addr += 1

    if addr > 256:
        raise AssemblerError('Program has %d instructions; maximum is 256' % addr)

    words = []
    for lineno, _, line in lines:
        parts = re.split(r'[,\s]+', line.strip())
        parts = [p for p in parts if p]
        mnemonic = parts[0].upper()
        if profile == 'RVCE':
            if mnemonic in ('ADD', 'SUB', 'AND', 'XOR', 'OR') and len(parts) == 4:
                parts = [mnemonic, parts[3], parts[1], parts[2]]
            elif mnemonic in ('MOV', 'NOT') and len(parts) == 3:
                if mnemonic == 'MOV' and re.fullmatch(r'#[0-9a-fA-F]', parts[1]):
                    mnemonic = 'MOVI'
                    parts = [mnemonic, parts[2], str(int(parts[1][1:], 16))]
                else:
                    parts = [mnemonic, parts[2], parts[1]]
            elif mnemonic != 'HALT' or len(parts) != 1:
                raise AssemblerError('Line %d: invalid manual instruction' % lineno)

        if mnemonic not in OPCODES:
            raise AssemblerError('Line %d: unknown mnemonic %r' % (lineno, mnemonic))
        if mnemonic not in allowed:
            raise AssemblerError('Line %d: %s is not in profile %s' % (lineno, mnemonic, profile))

        op   = OPCODES[mnemonic]
        word = op << 12

        try:
            if mnemonic in ('ADD', 'SUB', 'AND', 'XOR', 'OR'):
                rd  = _parse_reg(parts[1])
                rs1 = _parse_reg(parts[2])
                rs2 = _parse_reg(parts[3])
                word |= (rd << 9) | (rs1 << 6) | (rs2 << 3)
            elif mnemonic in ('MOV', 'NOT'):
                rd  = _parse_reg(parts[1])
                rs1 = _parse_reg(parts[2])
                word |= (rd << 9) | (rs1 << 6)
            elif mnemonic == 'MOVI':
                rd   = _parse_reg(parts[1])
                imm4 = _parse_imm(parts[2], 4)
                word |= (rd << 9) | (imm4 << 2)
            elif mnemonic == 'LOAD':
                rd       = _parse_reg(parts[1])
                addr_val = _resolve_label(parts[2], labels, lineno)
                word |= (rd << 9) | (addr_val & ADDR_MASK)
            elif mnemonic == 'STORE':
                rs1      = _parse_reg(parts[1])
                addr_val = _resolve_label(parts[2], labels, lineno)
                word |= (rs1 << 9) | (addr_val & ADDR_MASK)
            elif mnemonic == 'BRANCH':
                addr_val = _resolve_label(parts[1], labels, lineno)
                word |= addr_val & ADDR_MASK
            elif mnemonic == 'BRANCHC':
                cond_name = parts[1].upper()
                if cond_name not in CONDITION_CODES:
                    raise AssemblerError('Line %d: unknown condition %r' % (lineno, cond_name))
                cond     = CONDITION_CODES[cond_name]
                addr_val = _resolve_label(parts[2], labels, lineno)
                word |= (cond << 9) | (addr_val & ADDR_MASK)
            # HALT: opcode only
        except IndexError:
            raise AssemblerError('Line %d: too few operands for %s' % (lineno, mnemonic))

        words.append(word & INSTR_MASK)

    return words


# ---------------------------------------------------------------------------
# CPU execution
# ---------------------------------------------------------------------------

def _validate_cpu_args(source, profile, or_enabled, max_steps, initial_ram):
    if not isinstance(source, str):
        raise ValueError('source must be a string')
    if profile not in ('A', 'B', 'RVCE'):
        raise ValueError("profile must be A, B or RVCE")
    if not isinstance(or_enabled, bool):
        raise ValueError('or_enabled must be a bool')
    if not isinstance(max_steps, int) or isinstance(max_steps, bool) or not 1 <= max_steps <= 512:
        raise ValueError('max_steps must be 1-512')
    if initial_ram is not None:
        if not isinstance(initial_ram, list):
            raise ValueError('initial_ram must be a list')
        if not all(isinstance(v, int) and 0 <= v <= 15 for v in initial_ram):
            raise ValueError('initial_ram values must be 0-15')


def cpu_trace(source, profile='A', or_enabled=False, max_steps=128, initial_ram=None):
    """Assemble source and step the CPU, returning a full step trace.

    Each fetch-decode-execute cycle produces three trace steps:
      1. Fetch   -- PC read, instruction loaded from ROM
      2. Decode  -- instruction fields shown, buses A/B set
      3. Execute -- result written, bus C set, registers/RAM updated
    """
    _validate_cpu_args(source, profile, or_enabled, max_steps, initial_ram)

    try:
        rom = assemble(source, profile, or_enabled)
    except AssemblerError as exc:
        raise ValueError('Assembly error: %s' % exc) from exc

    state = _CpuState()
    if initial_ram:
        for i, v in enumerate(initial_ram[:256]):
            state.ram[i] = int(v) & DATA_MASK

    steps = []

    # Step 0: initial state
    steps.append({
        'index':           0,
        'label':           'Initial state',
        'state':           _state_dict(state),
        'changed':         [],
        'explanation_key': 'cpu.fetch',
    })

    cycle = 0
    while not state.halted and cycle < max_steps:
        pc = state.pc
        if pc >= len(rom):
            state.halted = True
            steps.append({
                'index':           len(steps),
                'label':           'PC=%d: end of program' % pc,
                'state':           _state_dict(state),
                'changed':         ['halt'],
                'explanation_key': 'cpu.halt',
            })
            break

        instr  = rom[pc]
        decode = _decode_instr(instr)
        name   = decode['name']
        rd, rs1, rs2 = decode['rd'], decode['rs1'], decode['rs2']

        # --- FETCH step ---
        fetch_state = state.copy()
        fetch_changed = ['instr', 'instr_hex', 'decode'] if cycle == 0 else ['pc', 'instr', 'instr_hex', 'decode']
        steps.append({
            'index':           len(steps),
            'label':           'Cycle %d Fetch: PC=%d -> %s' % (cycle + 1, pc, name),
            'state':           _state_dict(fetch_state, instr=instr, decode=decode),
            'changed':         fetch_changed,
            'explanation_key': 'cpu.fetch',
        })

        # --- DECODE step ---
        no_bus = ('BRANCH', 'BRANCHC', 'HALT', 'LOAD', 'STORE')
        bus_a = state.regs[rs1] if name not in no_bus else None
        bus_b = state.regs[rs2] if name in ('ADD', 'SUB', 'AND', 'XOR', 'OR') else None
        decode_changed = []
        if bus_a is not None:
            decode_changed.append('bus_a')
        if bus_b is not None:
            decode_changed.append('bus_b')
        steps.append({
            'index':           len(steps),
            'label':           'Cycle %d Decode: %s' % (cycle + 1, _instr_text(decode, profile)),
            'state':           _state_dict(state.copy(), instr=instr, decode=decode,
                                           bus_a=bus_a, bus_b=bus_b),
            'changed':         decode_changed,
            'explanation_key': 'cpu.decode',
        })

        # --- EXECUTE step ---
        prev_regs = list(state.regs)
        prev_ram  = list(state.ram)
        bus_c     = None
        expl_key  = 'cpu.execute.alu'

        state.pc = (pc + 1) & PC_MASK

        if name == 'MOV':
            result = state.regs[rs1]
            state.regs[rd] = result
            bus_c = result
            state.zero = (result == 0)

        elif name == 'ADD':
            full = state.regs[rs1] + state.regs[rs2]
            state.carry = bool(full & (1 << 4))
            result = full & DATA_MASK
            state.regs[rd] = result
            bus_c = result
            state.zero = (result == 0)

        elif name == 'SUB':
            full   = state.regs[rs1] - state.regs[rs2]
            state.carry = False
            result = full & DATA_MASK
            state.regs[rd] = result
            bus_c = result
            state.zero = (result == 0)

        elif name == 'AND':
            result = (state.regs[rs1] & state.regs[rs2]) & DATA_MASK
            state.regs[rd] = result
            bus_c = result
            state.zero = (result == 0)
            state.carry = False

        elif name == 'XOR':
            result = (state.regs[rs1] ^ state.regs[rs2]) & DATA_MASK
            state.regs[rd] = result
            bus_c = result
            state.zero = (result == 0)
            state.carry = False

        elif name == 'NOT':
            result = (~state.regs[rs1]) & DATA_MASK
            state.regs[rd] = result
            bus_c = result
            state.zero = (result == 0)
            state.carry = False

        elif name == 'OR':
            result = (state.regs[rs1] | state.regs[rs2]) & DATA_MASK
            state.regs[rd] = result
            bus_c = result
            state.zero = (result == 0)
            state.carry = False

        elif name == 'MOVI':
            result = decode['imm4']
            state.regs[rd] = result
            bus_c = result
            state.zero = (result == 0)
            expl_key = 'cpu.execute.movi'

        elif name == 'LOAD':
            result = state.ram[decode['addr']]
            state.regs[rd] = result
            bus_c = result
            state.zero = (result == 0)
            expl_key = 'cpu.execute.load'

        elif name == 'STORE':
            state.ram[decode['addr']] = state.regs[rs1]
            bus_a = state.regs[rs1]
            expl_key = 'cpu.execute.store'

        elif name == 'BRANCH':
            state.pc = decode['addr']
            expl_key = 'cpu.execute.branch'

        elif name == 'BRANCHC':
            cond  = decode['cond']
            taken = False
            if cond == 'ZERO'    and state.zero:      taken = True
            if cond == 'NONZERO' and not state.zero:  taken = True
            if cond == 'CARRY'   and state.carry:     taken = True
            if taken:
                state.pc = decode['addr']
            expl_key = 'cpu.execute.branchc'

        elif name == 'HALT':
            state.halted = True
            expl_key = 'cpu.halt'

        changed = ['pc']
        if state.regs != prev_regs:
            changed.append('regs')
        if state.ram != prev_ram:
            changed.append('ram')
        if bus_c is not None:
            changed.append('bus_c')
        if state.zero != fetch_state.zero:
            changed.append('zero')
        if state.carry != fetch_state.carry:
            changed.append('carry')
        if state.halted:
            changed.append('halt')

        steps.append({
            'index':           len(steps),
            'label':           'Cycle %d Execute: %s' % (cycle + 1, _instr_text(decode, profile)),
            'state':           _state_dict(state, instr=instr, decode=decode,
                                           bus_a=bus_a, bus_b=bus_b, bus_c=bus_c),
            'changed':         changed,
            'explanation_key': expl_key,
        })

        cycle += 1

    trace = {'version': 1, 'domain': 'cpu', 'steps': steps}
    validate_trace(trace)
    return trace


# ---------------------------------------------------------------------------
# Conformance checker
# ---------------------------------------------------------------------------

def check_cpu(spec, answer):
    """Check student-entered final register/RAM values against reference execution.

    spec keys: source, profile, or_enabled, max_steps, initial_ram, check
    answer: {'R0': '3', ...} for registers or {'0': '2', ...} for RAM
    """
    if not isinstance(answer, dict):
        return _verdict(False, 0, None, 'invalid_format')

    try:
        src        = str(spec['source'])
        profile    = str(spec.get('profile', 'A'))
        or_en      = bool(spec.get('or_enabled', False))
        max_steps  = int(spec.get('max_steps', 128))
        init_ram   = spec.get('initial_ram', [])
        check_mode = str(spec.get('check', 'registers'))
    except (KeyError, TypeError, ValueError):
        return _verdict(False, 0, None, 'invalid_format')

    try:
        trace = cpu_trace(src, profile, or_en, max_steps, init_ram if init_ram else None)
    except ValueError:
        return _verdict(False, 0, None, 'invalid_format')

    final = trace['steps'][-1]['state']
    expected_regs = final['regs']
    expected_ram  = final['ram']

    def _phex(v):
        try:
            return int(str(v).strip(), 16)
        except ValueError:
            return -1

    errors = []

    if check_mode in ('registers', 'both'):
        reg_ans = answer.get('registers', answer) if check_mode == 'both' else answer
        for i, reg_name in enumerate(['R%d' % j for j in range(8)]):
            if reg_name in reg_ans:
                given    = _phex(reg_ans[reg_name])
                expected = int(expected_regs[i], 16)
                if given != expected:
                    errors.append((i, 'wrong_register'))

    if check_mode in ('ram', 'both'):
        ram_ans = answer.get('ram', answer) if check_mode == 'both' else answer
        for addr_str, given_str in sorted(ram_ans.items()):
            try:
                addr     = int(str(addr_str))
                given    = _phex(given_str)
                expected = int(expected_ram[addr], 16)
                if given != expected:
                    errors.append((addr, 'wrong_ram'))
            except (ValueError, IndexError):
                return _verdict(False, 0, None, 'invalid_format')

    if not errors:
        return _verdict(True, 1.0, None, None)

    first_pos, first_cat = errors[0]
    partial = max(0.0, 1.0 - len(errors) / 8.0)
    return _verdict(False, partial, first_pos, first_cat)
