// Proves the Python and TypeScript engines return identical output (traces, labels and verdicts) for the same input.
// Cases live in packages/step-trace/<domain>-parity.json as [{fn, args}], so a new domain adds a file and edits nothing
// shared. fn is the Python name (signed_arith_trace); the TypeScript function is found by turning it into camelCase.
// Needs Python on the machine (CI has it). Locally it is skipped with a message if Python cannot be found.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const stepTrace = new URL('../step-trace/', import.meta.url);
const camel = (name) => name.replace(/_([a-z0-9])/g, (_, c) => c.toUpperCase());

const calls = [];
for (const file of readdirSync(stepTrace).filter((f) => f.endsWith('-parity.json')).sort()) {
  const domain = file.slice(0, -'-parity.json'.length);
  for (const call of JSON.parse(readFileSync(new URL(file, stepTrace), 'utf8'))) calls.push({ domain, fn: call.fn, args: call.args });
}
assert.ok(calls.length > 0, 'no parity cases found');

function findPython() {
  for (const command of [process.env.PYTHON, 'python3', 'python', 'py'].filter(Boolean)) {
    const probe = spawnSync(command, ['-c', 'print(40+2)'], { encoding: 'utf8' });
    if (probe.status === 0 && probe.stdout.trim() === '42') return command;
  }
  return null;
}

const python = findPython();
if (!python) {
  if (process.env.CI) throw new Error('Python is required for the parity test in CI');
  console.log('parity test skipped: no Python found on this machine (set PYTHON to run it)');
  process.exit(0);
}
const dir = fileURLToPath(new URL('../engines-py/', import.meta.url));
const run = spawnSync(python, ['dump_traces.py'], { cwd: dir, input: JSON.stringify(calls), encoding: 'utf8', maxBuffer: 1 << 28 });
assert.equal(run.status, 0, run.stderr);
const fromPython = JSON.parse(run.stdout);
assert.equal(fromPython.length, calls.length);

const modules = {};
let refusals = 0;
for (const [i, call] of calls.entries()) {
  modules[call.domain] ??= await import(`./${call.domain}.ts`);
  const implementation = modules[call.domain][camel(call.fn)];
  assert.equal(typeof implementation, 'function', `${call.domain}.ts does not export ${camel(call.fn)}`);
  assert.ok(!fromPython[i].missing, `${call.domain}.py does not define ${call.fn}`);
  let ts;
  try {
    ts = { ok: implementation(...call.args) };
  } catch {
    ts = { error: true };
  }
  assert.deepStrictEqual(ts, fromPython[i], `${call.domain}.${call.fn}(${JSON.stringify(call.args)}) differs between Python and TypeScript`);
  if (ts.error) refusals += 1;
}
console.log(`parity: ${calls.length} calls identical in Python and TypeScript (${refusals} refused by both)`);
