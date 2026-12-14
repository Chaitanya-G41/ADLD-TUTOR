/** One plain sentence per explanation_key for the cache simulator. */
export const explain: Record<string, string> = {
  'cache.start':
    'The cache is empty; every valid bit is 0 and no tags have been loaded.',
  'cache.hit':
    'The tag in the addressed cache line matches the requested address tag, so the data is supplied directly from cache without going to main memory.',
  'cache.miss.cold':
    'The block has never been loaded before (compulsory miss); a free cache line is filled from main memory.',
  'cache.miss.evict':
    'The required block is not in cache and all lines in the target set are occupied, so the replacement policy (LRU or FIFO) selects one line to evict before loading the new block.',
};
