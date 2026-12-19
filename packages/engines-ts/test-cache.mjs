import assert from 'node:assert/strict';
import { cacheTrace, checkCache } from './cache.ts';
import { assertTrace } from './trace.ts';
import { runVectors } from './vectorcheck.mjs';

for (const bits of [4, 8, 32]) {
  assertTrace(cacheTrace([2 ** bits - 1], 4, 1, 1, 'LRU', 1, 10, bits));
  assert.throws(() => cacheTrace([2 ** bits], 4, 1, 1, 'LRU', 1, 10, bits));
}

const count = runVectors('cache', (i) =>
  cacheTrace(
    i.address_trace, i.cache_lines ?? 8, i.block_size ?? 4,
    i.associativity ?? 1, i.policy ?? 'LRU',
    i.t_hit ?? 1.0, i.t_miss ?? 10.0, i.address_bits ?? 8
  )
);

function trace(opts) {
  const t = cacheTrace(
    opts.address_trace ?? [0],
    opts.cache_lines   ?? 4,
    opts.block_size    ?? 1,
    opts.associativity ?? 1,
    opts.policy        ?? 'LRU',
    opts.t_hit         ?? 1.0,
    opts.t_miss        ?? 10.0,
    opts.address_bits  ?? 4
  );
  assertTrace(t);
  return t;
}

// step 0 initial state
{
  const t = trace({ address_trace: [0] });
  assert.equal(t.steps[0].state.result, null);
  assert.deepEqual(t.steps[0].changed, []);
}

// contiguous indices
{
  const t = trace({ address_trace: [0, 4, 8] });
  t.steps.forEach((s, i) => assert.equal(s.index, i));
}

// cold miss on first access
{
  const t = trace({ address_trace: [0] });
  assert.equal(t.steps[1].state.result, 'miss');
  assert.equal(t.steps[1].explanation_key, 'cache.miss.cold');
}

// hit on repeated access
{
  const t = trace({ address_trace: [0, 0] });
  assert.equal(t.steps[2].state.result, 'hit');
}

// all cold misses
{
  const t = trace({ address_trace: [0, 1, 2, 3] });
  assert.equal(t.steps.at(-1).state.hit_ratio, 0.0);
}

// 0.75 hit ratio
{
  const t = trace({ address_trace: [0, 0, 0, 0] });
  assert.equal(t.steps.at(-1).state.hit_ratio, 0.75);
}

// AAT formula: 1 + 0.25*10 = 3.5
{
  const t = trace({ address_trace: [0, 0, 0, 0], t_hit: 1.0, t_miss: 10.0 });
  assert.equal(t.steps.at(-1).state.aat, 3.5);
}

// direct-mapped conflict (addresses 0 and 4 both map to index 0 in 4-line cache)
{
  const t = trace({ address_trace: [0, 4, 0, 4], cache_lines: 4, block_size: 1 });
  const results = t.steps.slice(1).map(s => s.state.result);
  assert.deepEqual(results, ['miss', 'miss', 'miss', 'miss']);
}

// fully associative: no conflict
{
  const t = trace({ address_trace: [0, 4, 0, 4], cache_lines: 4, associativity: 4 });
  const results = t.steps.slice(1).map(s => s.state.result);
  assert.deepEqual(results, ['miss', 'miss', 'hit', 'hit']);
}

// LRU eviction
{
  const t = trace({ address_trace: [0, 1, 0, 2, 0], cache_lines: 2, associativity: 2, policy: 'LRU' });
  const results = t.steps.slice(1).map(s => s.state.result);
  assert.deepEqual(results, ['miss', 'miss', 'hit', 'miss', 'hit']);
}

// FIFO eviction
{
  const t = trace({ address_trace: [0, 1, 2, 1, 0], cache_lines: 2, associativity: 2, policy: 'FIFO' });
  const results = t.steps.slice(1).map(s => s.state.result);
  assert.deepEqual(results, ['miss', 'miss', 'miss', 'hit', 'miss']);
}

// address decomposition
{
  const t = cacheTrace([0b10101100], 8, 4, 1, 'LRU', 1, 10, 8);
  const s = t.steps[1].state;
  assert.equal(s.offset_bits, 2);
  assert.equal(s.index_bits,  3);
  assert.equal(s.offset, 0);
  assert.equal(s.index,  3);
  assert.equal(s.tag,    5);
}

// block size > 1 spatial locality
{
  const t = cacheTrace([0, 1, 2, 3], 4, 4, 1, 'LRU', 1, 10, 8);
  const results = t.steps.slice(1).map(s => s.state.result);
  assert.deepEqual(results, ['miss', 'hit', 'hit', 'hit']);
}

// eviction records evicted_tag
{
  const t = cacheTrace([0, 4, 0, 4], 1, 1, 1, 'LRU', 1, 10, 4);
  assert.notEqual(t.steps[3].state.evicted_tag, null);
}

// validation errors
assert.throws(() => cacheTrace([0], 3, 1, 1, 'LRU', 1, 10, 4), /power of 2/);
assert.throws(() => cacheTrace([0], 4, 1, 1, 'RANDOM', 1, 10, 4));
assert.throws(() => cacheTrace([0], 4, 1, 8, 'LRU', 1, 10, 4), /associativity/);

// property test: reference LRU model
function refLRU(trace, lines, blockSize, assoc) {
  const setsCount = lines / assoc;
  const cache = Array.from({ length: setsCount }, () => []);
  return trace.map(addr => {
    const block = Math.floor(addr / blockSize);
    const idx   = block % setsCount;
    const tag   = Math.floor(block / setsCount);
    const s = cache[idx];
    const pos = s.indexOf(tag);
    if (pos >= 0) { s.splice(pos, 1); s.unshift(tag); return 'hit'; }
    if (s.length >= assoc) s.pop();
    s.unshift(tag);
    return 'miss';
  });
}
for (const assoc of [1, 2, 4]) {
  const addrs = Array.from({ length: 16 }, (_, i) => i % 8);
  const t = cacheTrace(addrs, 4, 1, assoc, 'LRU', 1, 10, 4);
  const actual   = t.steps.slice(1).map(s => s.state.result);
  const expected = refLRU(addrs, 4, 1, assoc);
  assert.deepEqual(actual, expected, `LRU property test assoc=${assoc}`);
}

// --- Checker ---
const spec0 = { address_trace: [0,0,0,0], cache_lines: 4, block_size: 1, associativity: 1,
                policy: 'LRU', t_hit: 1.0, t_miss: 10.0, address_bits: 4 };
assert.ok(checkCache({...spec0, question: 'hit_ratio'}, '0.75').correct);
assert.ok(!checkCache({...spec0, question: 'hit_ratio'}, '0.5').correct);
assert.equal(checkCache({...spec0, question: 'hit_ratio'}, '0.5').error_category, 'wrong_hit_ratio');
assert.ok(checkCache({...spec0, question: 'aat'}, '3.5').correct);
assert.ok(checkCache({...spec0, question: 'sequence'}, ['miss','hit','hit','hit']).correct);
assert.ok(!checkCache({...spec0, question: 'sequence'}, ['hit','hit','hit','hit']).correct);
assert.equal(checkCache({...spec0, question: 'hit_ratio'}, 'bad').error_category, 'invalid_format');

console.log(`cache: ${count} vectors, hit/miss/eviction and reference model checks passed`);
