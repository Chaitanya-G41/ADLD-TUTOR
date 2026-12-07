import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerTrace } from './register.ts';
import { assertTrace } from './trace.ts';

const vectors = JSON.parse(readFileSync(new URL('../step-trace/register-vectors.json', import.meta.url)));
for (const v of vectors) {
  assert.deepEqual(
    registerTrace(v.value, v.mode, v.cycles, v.direction ?? 'right').steps.map((s) => s.state.Q),
    v.expected,
  );
}

// SISO, SIPO, PISO, PIPO & Universal shift register checks
{
  const sipo = registerTrace(0, 'sipo', 4, 'right', '1011');
  assertTrace(sipo);
  assert.deepEqual(sipo.steps.map((s) => s.state.Q), ['0000', '1000', '0100', '1010', '1101']);

  const piso = registerTrace(0b1011, 'piso', 4, 'right');
  assertTrace(piso);
  assert.deepEqual(piso.steps.slice(1).map((s) => s.state.serial_out), ['1', '1', '0', '1']);

  const pipo = registerTrace(0b1101, 'pipo', 2, 'right');
  assertTrace(pipo);
  assert.deepEqual(pipo.steps.map((s) => s.state.Q), ['1101', '1101', '1101']);

  const univ = registerTrace(0, 'universal', 4, 'right', 0, [
    { op: 'load', data: 0b1010 },
    { op: 'hold' },
    { op: 'right', serial_in: 1 },
    { op: 'left', serial_in: 0 },
  ]);
  assertTrace(univ);
  assert.deepEqual(univ.steps.map((s) => s.state.Q), ['0000', '1010', '1010', '1101', '1010']);
}

console.log(`${vectors.length} browser engine vectors + SISO/SIPO/PISO/PIPO/universal passed`);
