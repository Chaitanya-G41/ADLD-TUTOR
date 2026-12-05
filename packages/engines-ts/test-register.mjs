import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerTrace } from './register.ts';
const vectors = JSON.parse(readFileSync(new URL('../step-trace/register-vectors.json', import.meta.url)));
for (const v of vectors) {
  assert.deepEqual(
    registerTrace(v.value, v.mode, v.cycles, v.direction ?? 'right').steps.map((s) => s.state.Q),
    v.expected,
  );
}
console.log(`${vectors.length} browser engine vectors passed`);
