"""Tests for the cache domain."""
import unittest

from cache import cache_trace, check_cache
from steptrace import validate_trace
from vectorcheck import run_vectors


class CacheVectorTests(unittest.TestCase):
    def test_width_boundary(self):
        for bits in (4, 8, 32):
            validate_trace(cache_trace([(1 << bits) - 1], 4, 1, address_bits=bits))
            with self.assertRaises(ValueError):
                cache_trace([1 << bits], 4, 1, address_bits=bits)

    def test_shared_vectors(self):
        def make_trace(inp):
            return cache_trace(
                address_trace = inp['address_trace'],
                cache_lines   = inp.get('cache_lines', 8),
                block_size    = inp.get('block_size', 4),
                associativity = inp.get('associativity', 1),
                policy        = inp.get('policy', 'LRU'),
                t_hit         = inp.get('t_hit', 1.0),
                t_miss        = inp.get('t_miss', 10.0),
                address_bits  = inp.get('address_bits', 8),
            )
        run_vectors(self, 'cache', make_trace)


class CacheTraceStructureTests(unittest.TestCase):
    def _trace(self, **kw):
        t = cache_trace(**kw)
        validate_trace(t)
        return t

    def test_step_0_is_initial_state(self):
        t = self._trace(address_trace=[0])
        self.assertEqual(t['steps'][0]['state']['result'], None)
        self.assertEqual(t['steps'][0]['changed'], [])

    def test_step_indices_contiguous(self):
        t = self._trace(address_trace=[0, 4, 8])
        for i, step in enumerate(t['steps']):
            self.assertEqual(step['index'], i)

    def test_cold_miss_on_first_access(self):
        t = self._trace(address_trace=[0], cache_lines=4, block_size=1)
        self.assertEqual(t['steps'][1]['state']['result'], 'miss')
        self.assertEqual(t['steps'][1]['explanation_key'], 'cache.miss.cold')

    def test_hit_on_repeated_access(self):
        t = self._trace(address_trace=[0, 0], cache_lines=4, block_size=1)
        self.assertEqual(t['steps'][2]['state']['result'], 'hit')
        self.assertEqual(t['steps'][2]['explanation_key'], 'cache.hit')

    def test_hit_ratio_all_misses(self):
        # 4 distinct blocks in direct-mapped 4-line cache (never hit same line twice)
        t = self._trace(
            address_trace=[0, 1, 2, 3],
            cache_lines=4, block_size=1, associativity=1
        )
        final = t['steps'][-1]['state']
        self.assertEqual(final['hit_ratio'], 0.0)

    def test_hit_ratio_all_hits_after_first(self):
        # Access same address repeatedly
        t = self._trace(
            address_trace=[0, 0, 0, 0],
            cache_lines=4, block_size=1
        )
        final = t['steps'][-1]['state']
        # 1 miss + 3 hits = 0.75
        self.assertAlmostEqual(final['hit_ratio'], 0.75)

    def test_aat_formula(self):
        # AAT = t_hit + miss_rate * t_miss = 1 + 0.5 * 10 = 6.0
        t = self._trace(
            address_trace=[0, 1, 0, 1],
            cache_lines=4, block_size=1,
            t_hit=1.0, t_miss=10.0
        )
        final = t['steps'][-1]['state']
        # 2 misses + 2 hits → hit_ratio=0.5 → AAT = 1 + 0.5*10 = 6.0
        self.assertAlmostEqual(final['aat'], 6.0)

    def test_direct_mapped_conflict(self):
        # 4-line direct-mapped, block_size=1, address_bits=4
        # Addresses 0 and 4 map to same line (index = addr % 4)
        t = self._trace(
            address_trace=[0, 4, 0, 4],
            cache_lines=4, block_size=1, associativity=1,
            address_bits=4
        )
        results = [s['state']['result'] for s in t['steps'][1:]]
        self.assertEqual(results, ['miss', 'miss', 'miss', 'miss'])

    def test_fully_associative_no_conflict(self):
        # Fully associative 4-way, same addresses that conflicted in direct
        t = self._trace(
            address_trace=[0, 4, 0, 4],
            cache_lines=4, block_size=1, associativity=4,
            address_bits=4
        )
        results = [s['state']['result'] for s in t['steps'][1:]]
        self.assertEqual(results, ['miss', 'miss', 'hit', 'hit'])

    def test_lru_eviction(self):
        # 2-way set-associative (effectively fully assoc for 2 lines)
        # LRU: when evicting, the least recently used line goes
        t = self._trace(
            address_trace=[0, 1, 0, 2, 0],  # 0,1 loaded; evict 1 for 2; then 0 hits
            cache_lines=2, block_size=1, associativity=2,
            address_bits=4, policy='LRU'
        )
        results = [s['state']['result'] for s in t['steps'][1:]]
        # miss, miss, hit, miss, hit
        self.assertEqual(results, ['miss', 'miss', 'hit', 'miss', 'hit'])

    def test_fifo_eviction_different_from_lru(self):
        # 2-line fully-assoc cache, FIFO
        # Access: 0,1 (fill); then 2 (evict 0 — first in); then 1 (hit); then 0 (evict 1)
        t = self._trace(
            address_trace=[0, 1, 2, 1, 0],
            cache_lines=2, block_size=1, associativity=2,
            address_bits=4, policy='FIFO'
        )
        results = [s['state']['result'] for s in t['steps'][1:]]
        self.assertEqual(results, ['miss', 'miss', 'miss', 'hit', 'miss'])

    def test_address_decomposition_direct(self):
        # 8 lines, block_size=4, address_bits=8
        # offset_bits=2, index_bits=3, tag_bits=3
        t = self._trace(
            address_trace=[0b10101100],  # = 0xAC = 172
            cache_lines=8, block_size=4, associativity=1,
            address_bits=8
        )
        s = t['steps'][1]['state']
        self.assertEqual(s['offset_bits'], 2)
        self.assertEqual(s['index_bits'],  3)
        self.assertEqual(s['tag_bits'],    3)
        # 0xAC = 10101100b
        # offset = 00 = 0, index = 011 = 3, tag = 101 = 5
        self.assertEqual(s['offset'], 0)   # bits [1:0]
        self.assertEqual(s['index'],  3)   # bits [4:2]
        self.assertEqual(s['tag'],    5)   # bits [7:5]

    def test_block_size_gt_1_groups_addresses(self):
        # block_size=4: addresses 0,1,2,3 all map to same block
        t = self._trace(
            address_trace=[0, 1, 2, 3],
            cache_lines=4, block_size=4, associativity=1,
            address_bits=8
        )
        results = [s['state']['result'] for s in t['steps'][1:]]
        # First access: miss; rest: hit (same block)
        self.assertEqual(results, ['miss', 'hit', 'hit', 'hit'])

    def test_eviction_step_records_evicted_tag(self):
        t = self._trace(
            address_trace=[0, 4, 0, 4],
            cache_lines=1, block_size=1, associativity=1,
            address_bits=4
        )
        # Steps 3 and 4 should have evicted_tag set (conflict)
        self.assertIsNotNone(t['steps'][3]['state']['evicted_tag'])

    def test_validation_raises_non_power_of_2_lines(self):
        with self.assertRaises(ValueError):
            cache_trace(address_trace=[0], cache_lines=3)

    def test_validation_raises_bad_policy(self):
        with self.assertRaises(ValueError):
            cache_trace(address_trace=[0], policy='RANDOM')

    def test_validation_raises_assoc_gt_lines(self):
        with self.assertRaises(ValueError):
            cache_trace(address_trace=[0], cache_lines=4, associativity=8)

    def test_property_reference_model(self):
        """Oracle: Python reference model must agree with cache_trace for all 3 mapping types."""
        for assoc in (1, 2, 4):
            with self.subTest(assoc=assoc):
                trace_data = [i % 8 for i in range(16)]
                t = cache_trace(
                    address_trace=trace_data,
                    cache_lines=4, block_size=1,
                    associativity=assoc,
                    address_bits=4,
                    policy='LRU'
                )
                # Verify hit/miss using reference model
                ref_results = _reference_lru(trace_data, 4, 1, assoc)
                trace_results = [s['state']['result'] for s in t['steps'][1:]]
                self.assertEqual(trace_results, ref_results)


def _reference_lru(trace, lines, block_size, assoc):
    """Independent reference LRU cache model for property testing."""
    sets_count = lines // assoc
    cache = [[] for _ in range(sets_count)]
    results = []
    for addr in trace:
        block = addr // block_size
        idx   = block % sets_count
        tag   = block // sets_count
        s = cache[idx]
        if tag in s:
            s.remove(tag)
            s.insert(0, tag)
            results.append('hit')
        else:
            if len(s) >= assoc:
                s.pop()   # evict LRU
            s.insert(0, tag)
            results.append('miss')
    return results


class CacheCheckerTests(unittest.TestCase):
    def _spec(self, trace, **kw):
        return {'address_trace': trace, 'cache_lines': 4, 'block_size': 1,
                'associativity': 1, 'policy': 'LRU', 't_hit': 1.0, 't_miss': 10.0,
                'address_bits': 4, **kw}

    def test_correct_hit_ratio(self):
        # [0,0,0,0]: 1 miss + 3 hits = 0.75
        spec = self._spec([0, 0, 0, 0], question='hit_ratio')
        result = check_cache(spec, '0.75')
        self.assertTrue(result['correct'])

    def test_wrong_hit_ratio(self):
        spec = self._spec([0, 0, 0, 0], question='hit_ratio')
        result = check_cache(spec, '0.5')
        self.assertFalse(result['correct'])
        self.assertEqual(result['error_category'], 'wrong_hit_ratio')

    def test_correct_aat(self):
        # 0.75 hit_ratio, t_hit=1, t_miss=10 → 1 + 0.25*10 = 3.5
        spec = self._spec([0, 0, 0, 0], question='aat')
        result = check_cache(spec, '3.5')
        self.assertTrue(result['correct'])

    def test_correct_sequence(self):
        spec = self._spec([0, 0], question='sequence')
        result = check_cache(spec, ['miss', 'hit'])
        self.assertTrue(result['correct'])

    def test_wrong_sequence(self):
        spec = self._spec([0, 0], question='sequence')
        result = check_cache(spec, ['hit', 'hit'])
        self.assertFalse(result['correct'])
        self.assertEqual(result['error_category'], 'wrong_sequence')
        self.assertEqual(result['first_wrong_position'], 0)

    def test_invalid_format(self):
        spec = self._spec([0], question='hit_ratio')
        result = check_cache(spec, 'not_a_number')
        self.assertEqual(result['error_category'], 'invalid_format')


if __name__ == '__main__':
    unittest.main()
