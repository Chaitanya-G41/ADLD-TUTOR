"""Domain: cache. Cache mapping and replacement simulator.

Supports:
  - Direct-mapped, fully associative, and set-associative mapping
  - Configurable: block size, number of cache lines, associativity
  - Replacement policies: FIFO and LRU
  - Address breakdown: tag / index / offset
  - Per-step hit/miss/eviction tracking
  - Hit ratio and average access time (AAT) computation

explanation_keys emitted:
  cache.start       initial empty cache state
  cache.hit         address found in cache (cache hit)
  cache.miss.cold   address not in cache, no eviction (compulsory miss)
  cache.miss.evict  address not in cache, eviction required (capacity/conflict miss)

error_category values from check_cache:
  wrong_hit_ratio   computed hit ratio does not match expected
  wrong_aat         computed AAT does not match expected
  wrong_sequence    hit/miss sequence does not match expected
  invalid_format    answer cannot be parsed

Sources: Hamacher, Computer Organization and Embedded Systems, Chapter 5 (Cache Memory).
"""
import math
import re

from grading import verdict as _verdict
from steptrace import validate_trace

# ---------------------------------------------------------------------------
# Validation helpers
# ---------------------------------------------------------------------------

def _validate_cache_args(
    address_trace: list,
    cache_lines:   int,
    block_size:    int,
    associativity: int,
    policy:        str,
    t_hit:         int | float,
    t_miss:        int | float,
    address_bits:  int,
):
    if not isinstance(address_trace, list) or not address_trace:
        raise ValueError('address_trace must be a non-empty list')
    if not all(isinstance(a, int) and a >= 0 for a in address_trace):
        raise ValueError('address_trace must contain non-negative integers')
    if len(address_trace) > 256:
        raise ValueError('address_trace must have at most 256 entries')

    if not isinstance(cache_lines, int) or isinstance(cache_lines, bool) or cache_lines < 1:
        raise ValueError('cache_lines must be a positive integer')
    if cache_lines > 256:
        raise ValueError('cache_lines must be at most 256')
    if not (cache_lines & (cache_lines - 1)) == 0:
        raise ValueError('cache_lines must be a power of 2')

    if not isinstance(block_size, int) or isinstance(block_size, bool) or block_size < 1:
        raise ValueError('block_size must be a positive integer')
    if block_size > 64:
        raise ValueError('block_size must be at most 64')
    if not (block_size & (block_size - 1)) == 0:
        raise ValueError('block_size must be a power of 2')

    if not isinstance(associativity, int) or isinstance(associativity, bool) or associativity < 1:
        raise ValueError('associativity must be a positive integer (1 = direct, 0 not allowed)')
    if associativity > cache_lines:
        raise ValueError('associativity cannot exceed cache_lines')

    # For fully associative: associativity == cache_lines
    sets = cache_lines // associativity
    if sets < 1:
        raise ValueError('cache_lines // associativity must be at least 1')
    if not (sets & (sets - 1)) == 0:
        raise ValueError('number of sets (cache_lines / associativity) must be a power of 2')

    if policy not in ('FIFO', 'LRU'):
        raise ValueError("policy must be 'FIFO' or 'LRU'")

    if not (isinstance(t_hit, (int, float)) and not isinstance(t_hit, bool) and t_hit > 0):
        raise ValueError('t_hit must be a positive number')
    if not (isinstance(t_miss, (int, float)) and not isinstance(t_miss, bool) and t_miss > t_hit):
        raise ValueError('t_miss must be greater than t_hit')

    if not isinstance(address_bits, int) or isinstance(address_bits, bool) or not 4 <= address_bits <= 32:
        raise ValueError('address_bits must be 4–32')
    if any(isinstance(a, bool) or a >= (1 << address_bits) for a in address_trace):
        raise ValueError('Address outside configured width')


# ---------------------------------------------------------------------------
# Address decomposition
# ---------------------------------------------------------------------------

def _decompose(address: int, block_size: int, sets: int, address_bits: int) -> tuple[int, int, int]:
    """Return (tag, index, offset) for the given address."""
    offset_bits = int(math.log2(block_size))
    index_bits  = int(math.log2(sets)) if sets > 1 else 0
    tag_bits    = address_bits - index_bits - offset_bits

    offset = address & ((1 << offset_bits) - 1)
    index  = (address >> offset_bits) & ((1 << index_bits) - 1) if index_bits > 0 else 0
    tag    = (address >> (offset_bits + index_bits)) & ((1 << tag_bits) - 1) if tag_bits > 0 else 0

    return tag, index, offset


# ---------------------------------------------------------------------------
# Cache simulation
# ---------------------------------------------------------------------------

def cache_trace(
    address_trace: list[int],
    cache_lines:   int   = 8,
    block_size:    int   = 4,
    associativity: int   = 1,
    policy:        str   = 'LRU',
    t_hit:         float = 1.0,
    t_miss:        float = 10.0,
    address_bits:  int   = 8,
) -> dict:
    """Simulate cache accesses and return a step trace.

    Parameters
    ----------
    address_trace : list of memory addresses to access in order
    cache_lines   : total number of cache lines (must be power of 2)
    block_size    : words per block (must be power of 2, >= 1)
    associativity : ways per set (1 = direct-mapped, cache_lines = fully associative)
    policy        : 'LRU' or 'FIFO'
    t_hit         : hit access time (cycles or ns)
    t_miss        : miss access time (cycles or ns)
    address_bits  : number of address bits (for tag/index/offset breakdown)

    Returns a step trace (version 1, domain 'cache').
    Step 0 is the initial empty cache.  Steps 1..N are one per address access.
    Each step state contains:
      address, tag, index, offset,
      result ('hit' or 'miss'),
      evicted_tag (or null),
      cache  (list of sets; each set is a list of {tag, valid} lines),
      hits, misses, hit_ratio, aat
    """
    _validate_cache_args(
        address_trace, cache_lines, block_size, associativity,
        policy, t_hit, t_miss, address_bits,
    )

    sets_count = cache_lines // associativity
    offset_bits = int(math.log2(block_size))
    index_bits  = int(math.log2(sets_count)) if sets_count > 1 else 0
    tag_bits    = address_bits - index_bits - offset_bits

    # cache_state: list of sets, each set is a list of `associativity` entries
    # Each entry: {'valid': bool, 'tag': int}
    # LRU order: index 0 = most recently used, last = least recently used
    # FIFO order: index 0 = first in, last = most recently filled
    empty_set = [{'valid': False, 'tag': 0}] * associativity
    cache_sets = [[dict(e) for e in empty_set] for _ in range(sets_count)]

    # FIFO/LRU counters per set: list of tags in order (0=head to evict for FIFO/LRU)
    order: list[list[int]] = [[] for _ in range(sets_count)]

    hits   = 0
    misses = 0

    def _snapshot_cache():
        """Return a JSON-serialisable snapshot of the cache state."""
        return [
            [{'valid': line['valid'], 'tag': line['tag']} for line in s]
            for s in cache_sets
        ]

    def _format_addr(a: int) -> str:
        return format(a, f'0{address_bits}b')

    steps = []

    # Step 0: initial state
    steps.append({
        'index':          0,
        'label':          'Initial empty cache',
        'state': {
            'address':     None,
            'tag':         None,
            'index':       None,
            'offset':      None,
            'result':      None,
            'evicted_tag': None,
            'cache':       _snapshot_cache(),
            'hits':        0,
            'misses':      0,
            'accesses':    0,
            'hit_ratio':   None,
            'aat':         None,
            'offset_bits': offset_bits,
            'index_bits':  index_bits,
            'tag_bits':    tag_bits,
        },
        'changed':        [],
        'explanation_key': 'cache.start',
    })

    for access_num, addr in enumerate(address_trace, start=1):
        tag, index, offset = _decompose(addr, block_size, sets_count, address_bits)
        s = cache_sets[index]
        ord_set = order[index]

        # Check hit
        hit = False
        for way, line in enumerate(s):
            if line['valid'] and line['tag'] == tag:
                hit = True
                # LRU: move to front
                if policy == 'LRU':
                    ord_set.remove(tag)
                    ord_set.insert(0, tag)
                break

        evicted_tag = None
        expl_key    = 'cache.hit'

        if hit:
            hits += 1
        else:
            misses += 1
            # Find a slot to fill
            free_way = next((i for i, line in enumerate(s) if not line['valid']), None)
            if free_way is not None:
                # Cold miss — fill free slot
                s[free_way]['valid'] = True
                s[free_way]['tag']   = tag
                ord_set.insert(0, tag)
                expl_key = 'cache.miss.cold'
            else:
                # Eviction required
                # Evict from the TAIL of ord_set (LRU = least recent; FIFO = oldest)
                evict_tag = ord_set.pop()
                evict_way = next(i for i, line in enumerate(s) if line['tag'] == evict_tag)
                evicted_tag = evict_tag
                s[evict_way]['tag'] = tag
                ord_set.insert(0, tag)
                expl_key = 'cache.miss.evict'

        accesses  = hits + misses
        hit_ratio = hits / accesses
        aat       = t_hit + (1 - hit_ratio) * t_miss

        steps.append({
            'index':          access_num,
            'label':          f'Access {access_num}: addr={format(addr, f"0{max(1,address_bits//4)}X")}h ({result_word(hit)})',
            'state': {
                'address':     addr,
                'address_bin': _format_addr(addr),
                'tag':         tag,
                'index':       index,
                'offset':      offset,
                'result':      'hit' if hit else 'miss',
                'evicted_tag': evicted_tag,
                'cache':       _snapshot_cache(),
                'hits':        hits,
                'misses':      misses,
                'accesses':    accesses,
                'hit_ratio':   round(hit_ratio, 4),
                'aat':         round(aat, 4),
                'offset_bits': offset_bits,
                'index_bits':  index_bits,
                'tag_bits':    tag_bits,
            },
            'changed': ['address', 'address_bin', 'tag', 'index', 'offset',
                        'result', 'cache', 'hits', 'misses', 'accesses',
                        'hit_ratio', 'aat']
            + (['evicted_tag'] if evicted_tag is not None else []),
            'explanation_key': expl_key,
        })

    trace = {'version': 1, 'domain': 'cache', 'steps': steps}
    validate_trace(trace)
    return trace


def result_word(hit: bool) -> str:
    return 'HIT' if hit else 'MISS'


# ---------------------------------------------------------------------------
# Checker
# ---------------------------------------------------------------------------

def check_cache(spec: dict, answer) -> dict:
    """Check student answers about cache behaviour.

    spec keys:
      address_trace, cache_lines, block_size, associativity, policy,
      t_hit, t_miss, address_bits
      question: 'hit_ratio' | 'aat' | 'sequence'

    answer:
      float for hit_ratio / aat, or list of 'hit'/'miss' strings for sequence
    """
    if not isinstance(answer, (int, float, str, list)):
        return _verdict(False, 0, None, 'invalid_format')

    try:
        trace = cache_trace(
            address_trace = spec['address_trace'],
            cache_lines   = int(spec.get('cache_lines', 8)),
            block_size    = int(spec.get('block_size', 4)),
            associativity = int(spec.get('associativity', 1)),
            policy        = str(spec.get('policy', 'LRU')),
            t_hit         = float(spec.get('t_hit', 1.0)),
            t_miss        = float(spec.get('t_miss', 10.0)),
            address_bits  = int(spec.get('address_bits', 8)),
        )
    except (ValueError, KeyError, TypeError):
        return _verdict(False, 0, None, 'invalid_format')

    final = trace['steps'][-1]['state']
    question = str(spec.get('question', 'hit_ratio'))

    if question == 'hit_ratio':
        expected = final['hit_ratio']
        try:
            given = float(str(answer).strip())
        except ValueError:
            return _verdict(False, 0, None, 'invalid_format')
        if abs(given - expected) < 0.001:
            return _verdict(True, 1.0, None, None)
        return _verdict(False, 0.0, None, 'wrong_hit_ratio')

    elif question == 'aat':
        expected = final['aat']
        try:
            given = float(str(answer).strip())
        except ValueError:
            return _verdict(False, 0, None, 'invalid_format')
        if abs(given - expected) < 0.01:
            return _verdict(True, 1.0, None, None)
        return _verdict(False, 0.0, None, 'wrong_aat')

    elif question == 'sequence':
        expected_seq = [s['state']['result'] for s in trace['steps'][1:]]
        if not isinstance(answer, list):
            return _verdict(False, 0, None, 'invalid_format')
        given_seq = [str(x).lower() for x in answer]
        if len(given_seq) != len(expected_seq):
            return _verdict(False, 0.0, None, 'wrong_sequence')
        for i, (g, e) in enumerate(zip(given_seq, expected_seq)):
            if g != e:
                return _verdict(False, i / len(expected_seq), i, 'wrong_sequence')
        return _verdict(True, 1.0, None, None)

    return _verdict(False, 0, None, 'invalid_format')
