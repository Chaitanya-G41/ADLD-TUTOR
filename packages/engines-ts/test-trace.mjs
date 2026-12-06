import assert from 'node:assert/strict';
import { assertTrace } from './trace.ts';
import { registerTrace } from './register.ts';

const good = () => ({
  version: 1,
  steps: [
    { index: 0, label: 'Start', state: { Q: '0001' }, changed: [], explanation_key: 'demo.start' },
    { index: 1, label: 'Clock 1', state: { Q: '0010' }, changed: ['Q'], explanation_key: 'demo.shift' },
  ],
});

assertTrace(good());
for (const mode of ['ring', 'johnson', 'left', 'right', 'hold']) {
  for (const direction of ['right', 'left']) assertTrace(registerTrace(5, mode, 8, direction));
}

const rejects = (mutate, fragment) => {
  const trace = good();
  mutate(trace);
  assert.throws(() => assertTrace(trace), (error) => error.message.includes(fragment), fragment);
};
rejects((t) => { t.version = 2; }, 'version');
rejects((t) => { t.steps = []; }, 'at least one step');
rejects((t) => { t.extra = 1; }, 'Trace keys');
rejects((t) => { t.domain = 'Bad Name'; }, 'domain');
rejects((t) => { t.steps[1].index = 5; }, 'index');
rejects((t) => { t.steps[1].label = '  '; }, 'label');
rejects((t) => { t.steps[1].state = {}; }, 'state');
rejects((t) => { t.steps[1].state = { Q: Number.NaN }; }, 'plain JSON');
rejects((t) => { t.steps[1].changed = ['Z']; }, 'not in state');
rejects((t) => { t.steps[0].changed = ['Q']; }, 'starting state');
rejects((t) => { t.steps[1].explanation_key = 'NoDots'; }, 'explanation_key');
rejects((t) => { t.steps[1].note = 3; }, 'note');
rejects((t) => { t.steps[1].color = 'red'; }, 'unexpected keys');
console.log('trace contract checks passed');
