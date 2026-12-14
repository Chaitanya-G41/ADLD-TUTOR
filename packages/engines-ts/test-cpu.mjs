import assert from 'node:assert/strict';
import { cpuTrace, assemble, checkCpu } from './cpu.ts';
import { assertTrace } from './trace.ts';
import { runVectors } from './vectorcheck.mjs';

const count = runVectors('cpu', (i) =>
  cpuTrace(i.source, i.profile ?? 'A', i.or_enabled ?? false, i.max_steps ?? 128, i.initial_ram ?? null)
);

// --- Assembler ---
{
  const w = assemble('MOVI R3, 5');
  assert.equal(w.length, 1);
  assert.equal((w[0] >> 12) & 0xF, 0b0111, 'MOVI opcode');
  assert.equal((w[0] >> 9) & 0x7, 3, 'rd=3');
  assert.equal((w[0] >> 2) & 0xF, 5, 'imm4=5');
}
{
  const w = assemble('ADD R1, R2, R3');
  assert.equal((w[0] >> 12) & 0xF, 0b0001);
  assert.equal((w[0] >> 9) & 0x7, 1);
  assert.equal((w[0] >> 6) & 0x7, 2);
  assert.equal((w[0] >> 3) & 0x7, 3);
}
{
  const w = assemble('HALT');
  assert.equal((w[0] >> 12) & 0xF, 0b1111);
}
// Label resolution
{
  const w = assemble('MOVI R0, 1\nloop:\nADD R0, R0, R0\nBRANCH loop', 'B');
  assert.equal((w[2] >> 12) & 0xF, 0b1010); // BRANCH opcode
  assert.equal(w[2] & 0xFF, 1);             // label 'loop' = address 1
}
// Profile A rejects LOAD
assert.throws(() => assemble('LOAD R0, 0', 'A'), /profile/i);
// Profile B accepts LOAD
assert.ok(assemble('LOAD R0, 5', 'B').length === 1);
// OR disabled by default
assert.throws(() => assemble('OR R0, R1, R2', 'A', false));
// OR enabled
assert.ok(assemble('OR R0, R1, R2', 'A', true).length === 1);
// IMM out of range
assert.throws(() => assemble('MOVI R0, 16'));

// --- CPU execution ---
function finalState(src, profile = 'A', orEnabled = false, initialRam = null) {
  const t = cpuTrace(src, profile, orEnabled, 128, initialRam);
  assertTrace(t);
  return t.steps.at(-1).state;
}

// MOVI
assert.equal(parseInt(finalState('MOVI R3, 9\nHALT').regs[3], 16), 9);

// ADD wraps to 4 bits, carry set
{
  const f = finalState('MOVI R0, 15\nMOVI R1, 2\nADD R2, R0, R1\nHALT');
  assert.equal(parseInt(f.regs[2], 16), 1);
  assert.equal(f.carry, true);
}

// SUB
assert.equal(parseInt(finalState('MOVI R0, 7\nMOVI R1, 3\nSUB R2, R0, R1\nHALT').regs[2], 16), 4);

// AND
assert.equal(parseInt(finalState('MOVI R0, 12\nMOVI R1, 10\nAND R2, R0, R1\nHALT').regs[2], 16), 8);

// XOR
assert.equal(parseInt(finalState('MOVI R0, 12\nMOVI R1, 10\nXOR R2, R0, R1\nHALT').regs[2], 16), 6);

// NOT
assert.equal(parseInt(finalState('MOVI R0, 5\nNOT R1, R0\nHALT').regs[1], 16), 10);

// MOV
assert.equal(parseInt(finalState('MOVI R0, 7\nMOV R3, R0\nHALT').regs[3], 16), 7);

// Zero flag
assert.equal(finalState('MOVI R0, 5\nXOR R1, R0, R0\nHALT').zero, true);

// LOAD/STORE
{
  const f = finalState('MOVI R0, 11\nSTORE R0, 50\nMOVI R0, 0\nLOAD R1, 50\nHALT', 'B');
  assert.equal(parseInt(f.regs[1], 16), 11);
  assert.equal(parseInt(f.ram[50], 16), 11);
}

// BRANCH
assert.equal(parseInt(finalState('BRANCH 2\nMOVI R0, 15\nMOVI R0, 7\nHALT', 'B').regs[0], 16), 7);

// BRANCHC taken
assert.equal(parseInt(finalState('MOVI R0, 3\nXOR R0, R0, R0\nBRANCHC ZERO, 3\nMOVI R1, 5\nHALT', 'B').regs[1], 16), 5);

// BRANCHC not taken
assert.equal(parseInt(finalState('MOVI R0, 3\nBRANCHC ZERO, 3\nMOVI R1, 2\nHALT', 'B').regs[1], 16), 2);

// OR
assert.equal(parseInt(finalState('MOVI R0, 5\nMOVI R1, 10\nOR R2, R0, R1\nHALT', 'A', true).regs[2], 16), 15);

// HALT stops execution
assert.equal(parseInt(finalState('HALT\nMOVI R0, 15').regs[0], 16), 0);

// Step indices contiguous
{
  const t = cpuTrace('MOVI R0, 1\nHALT');
  t.steps.forEach((s, i) => assert.equal(s.index, i));
}

// Fetch/decode/execute keys present
{
  const t = cpuTrace('MOVI R0, 1\nHALT');
  const keys = t.steps.map(s => s.explanation_key);
  assert.ok(keys.includes('cpu.fetch'));
  assert.ok(keys.includes('cpu.decode'));
  assert.ok(keys.includes('cpu.execute.movi'));
  assert.ok(keys.includes('cpu.halt'));
}

// Invalid profile throws
assert.throws(() => cpuTrace('HALT', 'C'));

// --- Checker ---
assert.ok(checkCpu({source: 'MOVI R0, 7\nHALT', profile: 'A'}, {R0: '7'}).correct);
assert.ok(!checkCpu({source: 'MOVI R0, 7\nHALT', profile: 'A'}, {R0: '5'}).correct);
assert.equal(checkCpu({source: 'MOVI R0, 7\nHALT'}, {R0: '5'}).error_category, 'wrong_register');
assert.equal(checkCpu({source: 'HALT'}, 'bad').error_category, 'invalid_format');

// RAM check
assert.ok(checkCpu({source: 'MOVI R0, 11\nSTORE R0, 50\nHALT', profile: 'B', check: 'ram'}, {'50': 'B'}).correct);

console.log(`cpu: ${count} vectors, assembler and execution tests passed`);
