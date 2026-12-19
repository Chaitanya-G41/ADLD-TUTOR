/**
 * Domain: cache — browser twin of packages/engines-py/cache.py.
 * Cache mapping and replacement simulator.
 * Not trusted for grading; the Python engine is authoritative.
 */
import type { StepTrace, TraceStep, Verdict } from './trace';

function verdict(correct: boolean, partial: number, first: number | null, cat: string | null): Verdict {
  return { correct, partial_credit: partial, first_wrong_position: first, error_category: correct ? null : cat };
}

function log2(n: number): number { return Math.log2(n) | 0; }

function decompose(address: number, blockSize: number, sets: number, addrBits: number): [number, number, number] {
  const offsetBits = log2(blockSize);
  const indexBits  = sets > 1 ? log2(sets) : 0;
  const tagBits    = addrBits - indexBits - offsetBits;
  const offset = address & ((1 << offsetBits) - 1);
  const index  = indexBits > 0 ? (address >> offsetBits) & ((1 << indexBits) - 1) : 0;
  const tag    = tagBits > 0 ? (address >> (offsetBits + indexBits)) & ((1 << tagBits) - 1) : 0;
  return [tag, index, offset];
}

interface CacheLine { valid: boolean; tag: number; }

export function cacheTrace(
  addressTrace: number[],
  cacheLines   = 8,
  blockSize    = 4,
  associativity = 1,
  policy       = 'LRU',
  tHit         = 1.0,
  tMiss        = 10.0,
  addressBits  = 8,
): StepTrace {
  // Validation
  if (!Array.isArray(addressTrace) || addressTrace.length === 0) throw new Error('addressTrace must be a non-empty array');
  if (addressTrace.length > 256) throw new Error('addressTrace must have at most 256 entries');
  if (!addressTrace.every(a => Number.isInteger(a) && a >= 0)) throw new Error('addressTrace must contain non-negative integers');
  if (!Number.isInteger(cacheLines) || cacheLines < 1 || cacheLines > 256) throw new Error('cacheLines must be 1–256');
  if ((cacheLines & (cacheLines - 1)) !== 0) throw new Error('cacheLines must be a power of 2');
  if (!Number.isInteger(blockSize) || blockSize < 1 || blockSize > 64) throw new Error('blockSize must be 1–64');
  if ((blockSize & (blockSize - 1)) !== 0) throw new Error('blockSize must be a power of 2');
  if (!Number.isInteger(associativity) || associativity < 1 || associativity > cacheLines) throw new Error('associativity must be 1–cacheLines');
  const setsCount = cacheLines / associativity;
  if (!Number.isInteger(setsCount) || (setsCount & (setsCount - 1)) !== 0) throw new Error('cacheLines / associativity must be a power of 2');
  if (policy !== 'LRU' && policy !== 'FIFO') throw new Error("policy must be 'LRU' or 'FIFO'");
  if (typeof tHit !== 'number' || tHit <= 0) throw new Error('tHit must be positive');
  if (typeof tMiss !== 'number' || tMiss <= tHit) throw new Error('tMiss must be > tHit');
  if (!Number.isInteger(addressBits) || addressBits < 4 || addressBits > 32) throw new Error('addressBits must be 4–32');
  if (addressTrace.some(a => a >= 2 ** addressBits)) throw new Error('Address outside configured width');

  const offsetBits = log2(blockSize);
  const indexBits  = setsCount > 1 ? log2(setsCount) : 0;
  const tagBits    = addressBits - indexBits - offsetBits;

  const cacheSets: CacheLine[][] = Array.from({ length: setsCount }, () =>
    Array.from({ length: associativity }, () => ({ valid: false, tag: 0 }))
  );
  const order: number[][] = Array.from({ length: setsCount }, () => []);

  let hits = 0;
  let misses = 0;

  function snapshotCache(): CacheLine[][] {
    return cacheSets.map(s => s.map(l => ({ ...l })));
  }

  function hexAddr(a: number): string {
    return a.toString(16).toUpperCase().padStart(Math.max(1, Math.ceil(addressBits / 4)), '0') + 'h';
  }

  const steps: TraceStep[] = [];
  steps.push({
    index: 0, label: 'Initial empty cache',
    state: {
      address: null, tag: null, index: null, offset: null,
      result: null, evicted_tag: null,
      cache: snapshotCache(), hits: 0, misses: 0, accesses: 0,
      hit_ratio: null, aat: null,
      offset_bits: offsetBits, index_bits: indexBits, tag_bits: tagBits,
    },
    changed: [], explanation_key: 'cache.start',
  });

  for (let i = 0; i < addressTrace.length; i++) {
    const addr = addressTrace[i];
    const [tag, index, offset] = decompose(addr, blockSize, setsCount, addressBits);
    const s = cacheSets[index];
    const ordSet = order[index];

    let hit = false;
    for (const line of s) {
      if (line.valid && line.tag === tag) {
        hit = true;
        if (policy === 'LRU') {
          const pos = ordSet.indexOf(tag);
          if (pos >= 0) ordSet.splice(pos, 1);
          ordSet.unshift(tag);
        }
        break;
      }
    }

    let evictedTag: number | null = null;
    let explKey = 'cache.hit';

    if (hit) {
      hits++;
    } else {
      misses++;
      const freeIdx = s.findIndex(l => !l.valid);
      if (freeIdx >= 0) {
        s[freeIdx].valid = true;
        s[freeIdx].tag   = tag;
        ordSet.unshift(tag);
        explKey = 'cache.miss.cold';
      } else {
        const evictTag = ordSet.pop()!;
        const evictWay = s.findIndex(l => l.tag === evictTag);
        evictedTag = evictTag;
        s[evictWay].tag = tag;
        ordSet.unshift(tag);
        explKey = 'cache.miss.evict';
      }
    }

    const accesses = hits + misses;
    const hitRatio = hits / accesses;
    const aat      = tHit + (1 - hitRatio) * tMiss;

    const changed = ['address', 'address_bin', 'tag', 'index', 'offset', 'result', 'cache',
                     'hits', 'misses', 'accesses', 'hit_ratio', 'aat'];
    if (evictedTag !== null) changed.push('evicted_tag');

    steps.push({
      index: i + 1,
      label: `Access ${i + 1}: addr=${hexAddr(addr)} (${hit ? 'HIT' : 'MISS'})`,
      state: {
        address: addr,
        address_bin: addr.toString(2).padStart(addressBits, '0'),
        tag, index, offset,
        result: hit ? 'hit' : 'miss',
        evicted_tag: evictedTag,
        cache: snapshotCache(),
        hits, misses, accesses,
        hit_ratio: Math.round(hitRatio * 10000) / 10000,
        aat:       Math.round(aat * 10000) / 10000,
        offset_bits: offsetBits, index_bits: indexBits, tag_bits: tagBits,
      },
      changed,
      explanation_key: explKey,
    });
  }

  return { version: 1, domain: 'cache', steps };
}

export function checkCache(spec: Record<string, unknown>, answer: unknown): Verdict {
  let trace: StepTrace;
  try {
    trace = cacheTrace(
      spec['address_trace'] as number[],
      Number(spec['cache_lines'] ?? 8),
      Number(spec['block_size'] ?? 4),
      Number(spec['associativity'] ?? 1),
      String(spec['policy'] ?? 'LRU'),
      Number(spec['t_hit'] ?? 1.0),
      Number(spec['t_miss'] ?? 10.0),
      Number(spec['address_bits'] ?? 8),
    );
  } catch {
    return verdict(false, 0, null, 'invalid_format');
  }

  const final = trace.steps[trace.steps.length - 1].state as Record<string, unknown>;
  const question = String(spec['question'] ?? 'hit_ratio');

  if (question === 'hit_ratio') {
    const exp = final['hit_ratio'] as number;
    const given = parseFloat(String(answer));
    if (isNaN(given)) return verdict(false, 0, null, 'invalid_format');
    return Math.abs(given - exp) < 0.001 ? verdict(true, 1, null, null) : verdict(false, 0, null, 'wrong_hit_ratio');
  }
  if (question === 'aat') {
    const exp = final['aat'] as number;
    const given = parseFloat(String(answer));
    if (isNaN(given)) return verdict(false, 0, null, 'invalid_format');
    return Math.abs(given - exp) < 0.01 ? verdict(true, 1, null, null) : verdict(false, 0, null, 'wrong_aat');
  }
  if (question === 'sequence') {
    if (!Array.isArray(answer)) return verdict(false, 0, null, 'invalid_format');
    const expSeq = trace.steps.slice(1).map(s => (s.state as Record<string, unknown>)['result'] as string);
    const givSeq = (answer as unknown[]).map(x => String(x).toLowerCase());
    if (givSeq.length !== expSeq.length) return verdict(false, 0, null, 'wrong_sequence');
    for (let i = 0; i < expSeq.length; i++) {
      if (givSeq[i] !== expSeq[i]) return verdict(false, i / expSeq.length, i, 'wrong_sequence');
    }
    return verdict(true, 1, null, null);
  }
  return verdict(false, 0, null, 'invalid_format');
}
