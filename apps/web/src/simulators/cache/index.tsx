import { useState } from 'react';
import { cacheTrace } from '../../../../../packages/engines-ts/cache';
import { StateTable, type StateColumn } from '../shared/StateTable';
import { StepBar } from '../shared/StepBar';
import { parseWhole, useTrace } from '../shared/useTrace';
import { useStepper } from '../shared/useStepper';
import type { SimulatorMeta } from '../types';
import { explain } from './explain';

// ---------------------------------------------------------------------------
// Example address traces (from Hamacher Ch.5 — original sequences)
// ---------------------------------------------------------------------------
const EXAMPLES = [
  {
    label: 'Direct-mapped conflict',
    trace: '0, 4, 0, 4, 0',
    cacheLines: 4, blockSize: 1, assoc: 1, policy: 'LRU',
    addrBits: 4, tHit: 1, tMiss: 10,
  },
  {
    label: 'Spatial locality (block size = 4)',
    trace: '0, 1, 2, 3, 8, 9, 10, 11',
    cacheLines: 4, blockSize: 4, assoc: 1, policy: 'LRU',
    addrBits: 8, tHit: 1, tMiss: 10,
  },
  {
    label: 'LRU vs FIFO comparison',
    trace: '0, 1, 2, 0, 1, 3, 0, 1',
    cacheLines: 4, blockSize: 1, assoc: 2, policy: 'LRU',
    addrBits: 4, tHit: 1, tMiss: 10,
  },
  {
    label: '4-way set-associative',
    trace: '0, 1, 2, 3, 0, 1, 2, 3',
    cacheLines: 4, blockSize: 1, assoc: 4, policy: 'LRU',
    addrBits: 4, tHit: 1, tMiss: 10,
  },
];

const COLUMNS: StateColumn[] = [
  { key: 'address',  label: 'Address' },
  { key: 'tag',      label: 'Tag' },
  { key: 'index',    label: 'Index' },
  { key: 'offset',   label: 'Offset' },
  { key: 'result',   label: 'Result' },
  { key: 'hits',     label: 'Hits' },
  { key: 'misses',   label: 'Misses' },
  { key: 'hit_ratio', label: 'Hit ratio' },
  { key: 'aat',      label: 'AAT' },
];

function parseTrace(text: string): number[] | null {
  const parts = text.split(/[,\s]+/).filter(Boolean);
  const nums  = parts.map((p) => {
    const v = p.startsWith('0x') ? parseInt(p, 16) : parseInt(p, 10);
    return isNaN(v) ? null : v;
  });
  return nums.some((v) => v === null) ? null : (nums as number[]);
}

function CacheSimulator() {
  const [exampleIdx, setExampleIdx] = useState(0);
  const ex = EXAMPLES[exampleIdx];

  const [traceText,  setTraceText]  = useState(ex.trace);
  const [cacheLines, setCacheLines] = useState(ex.cacheLines);
  const [blockSize,  setBlockSize]  = useState(ex.blockSize);
  const [assoc,      setAssoc]      = useState(ex.assoc);
  const [policy,     setPolicy]     = useState<'LRU' | 'FIFO'>(ex.policy as 'LRU' | 'FIFO');
  const [addrBits,   setAddrBits]   = useState(ex.addrBits);
  const [tHit,       setTHit]       = useState<string>(String(ex.tHit));
  const [tMiss,      setTMiss]      = useState<string>(String(ex.tMiss));

  const addrList  = parseTrace(traceText);
  const tHitNum   = parseWhole(tHit) ?? 1;
  const tMissNum  = parseWhole(tMiss) ?? 10;

  const { trace, error } = useTrace(() => {
    if (!addrList) throw new Error('Enter a comma-separated list of addresses.');
    return cacheTrace(addrList, cacheLines, blockSize, assoc, policy, tHitNum, tMissNum, addrBits);
  }, [addrList, cacheLines, blockSize, assoc, policy, tHitNum, tMissNum, addrBits]);

  const stepper = useStepper(trace?.steps.length ?? 1);
  if (!trace) return <p className="sim-error" role="alert">{error}</p>;

  const step  = trace.steps[stepper.step];
  const state = step.state as Record<string, unknown>;
  const final = trace.steps[trace.steps.length - 1].state as Record<string, unknown>;

  function loadExample(idx: number) {
    const e = EXAMPLES[idx];
    setExampleIdx(idx);
    setTraceText(e.trace);
    setCacheLines(e.cacheLines);
    setBlockSize(e.blockSize);
    setAssoc(e.assoc);
    setPolicy(e.policy as 'LRU' | 'FIFO');
    setAddrBits(e.addrBits);
    setTHit(String(e.tHit));
    setTMiss(String(e.tMiss));
    stepper.reset();
  }

  const offsetBits = state['offset_bits'] as number ?? 0;
  const indexBits  = state['index_bits']  as number ?? 0;
  const tagBits    = state['tag_bits']    as number ?? 0;

  const result  = state['result']  as string | null;
  const hitRatio = final['hit_ratio'] as number | null;
  const aat      = final['aat']       as number | null;

  // Render the cache state as a table
  const cacheSnapshot = state['cache'] as Array<Array<{ valid: boolean; tag: number }>>;
  const setsCount = cacheSnapshot?.length ?? 0;

  return (
    <>
      <h1>Cache simulator</h1>
      <p>
        Step through a memory address trace and watch the cache fill, hit and evict.
        Every address is broken into tag / index / offset.
      </p>

      <section>
        <div className="controls">
          <label>
            Example
            <select value={exampleIdx} onChange={(e) => loadExample(Number(e.target.value))}>
              {EXAMPLES.map((ex, i) => <option key={i} value={i}>{ex.label}</option>)}
            </select>
          </label>
          <label>
            Address trace (decimal, comma-separated)
            <input
              value={traceText}
              onChange={(e) => { setTraceText(e.target.value); stepper.reset(); }}
              style={{ width: 260 }}
              aria-label="Address trace"
            />
          </label>
          <label>
            Cache lines (power of 2)
            <select value={cacheLines} onChange={(e) => { setCacheLines(Number(e.target.value)); stepper.reset(); }}>
              {[1, 2, 4, 8, 16, 32, 64].map((v) => <option key={v} value={v}>{v}</option>)}
            </select>
          </label>
          <label>
            Block size (power of 2)
            <select value={blockSize} onChange={(e) => { setBlockSize(Number(e.target.value)); stepper.reset(); }}>
              {[1, 2, 4, 8, 16, 32, 64].map((v) => <option key={v} value={v}>{v}</option>)}
            </select>
          </label>
          <label>
            Associativity (ways)
            <select value={assoc} onChange={(e) => { setAssoc(Number(e.target.value)); stepper.reset(); }}>
              {[1, 2, 4, 8, 16].filter((v) => v <= cacheLines).map((v) => (
                <option key={v} value={v}>{v === 1 ? '1 (direct-mapped)' : v === cacheLines ? `${v} (fully associative)` : String(v)}</option>
              ))}
            </select>
          </label>
          <label>
            Replacement policy
            <select value={policy} onChange={(e) => { setPolicy(e.target.value as 'LRU' | 'FIFO'); stepper.reset(); }}>
              <option value="LRU">LRU</option>
              <option value="FIFO">FIFO</option>
            </select>
          </label>
          <label>
            Address bits
            <select value={addrBits} onChange={(e) => { setAddrBits(Number(e.target.value)); stepper.reset(); }}>
              {[4, 6, 8, 10, 12, 16].map((v) => <option key={v} value={v}>{v}</option>)}
            </select>
          </label>
          <label>
            t<sub>hit</sub>
            <input type="number" min={1} value={tHit} onChange={(e) => { setTHit(e.target.value); stepper.reset(); }} style={{ width: 60 }} aria-label="Hit time" />
          </label>
          <label>
            t<sub>miss</sub>
            <input type="number" min={1} value={tMiss} onChange={(e) => { setTMiss(e.target.value); stepper.reset(); }} style={{ width: 60 }} aria-label="Miss time" />
          </label>
        </div>

        {error && <p className="sim-error" role="alert">{error}</p>}

        <p className="why">
          <strong>{step.label}</strong>
          {' — '}{explain[step.explanation_key]}
        </p>

        {result !== null && (
          <p role="status" aria-live="polite">
            Access result:{' '}
            <strong aria-label={result === 'hit' ? 'Cache hit' : 'Cache miss'}>
              {result === 'hit' ? 'HIT' : 'MISS'}
            </strong>
            {state['evicted_tag'] !== null && state['evicted_tag'] !== undefined && (
              <> — evicted tag <code>{String(state['evicted_tag'])}</code></>
            )}
          </p>
        )}
      </section>

      <section>
        <h2>Address breakdown</h2>
        {state['address'] !== null ? (
          <table style={{ borderCollapse: 'collapse', fontSize: '0.875rem' }}>
            <caption className="sr-only">Address field breakdown</caption>
            <thead>
              <tr>
                <th scope="col" style={{ padding: '4px 12px 4px 0' }}>Field</th>
                <th scope="col" style={{ padding: '4px 12px 4px 0' }}>Bits</th>
                <th scope="col" style={{ padding: '4px 12px 4px 0' }}>Value</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td style={{ padding: '2px 12px 2px 0' }}>Tag</td>
                <td style={{ fontFamily: 'monospace', padding: '2px 12px 2px 0' }}>[{addrBits - 1}:{indexBits + offsetBits}]</td>
                <td style={{ fontFamily: 'monospace', padding: '2px 12px 2px 0' }}>{String(state['tag'])} ({tagBits} bit{tagBits !== 1 ? 's' : ''})</td>
              </tr>
              <tr>
                <td style={{ padding: '2px 12px 2px 0' }}>Index</td>
                <td style={{ fontFamily: 'monospace', padding: '2px 12px 2px 0' }}>[{indexBits + offsetBits - 1}:{offsetBits}]</td>
                <td style={{ fontFamily: 'monospace', padding: '2px 12px 2px 0' }}>{String(state['index'])} ({indexBits} bit{indexBits !== 1 ? 's' : ''})</td>
              </tr>
              <tr>
                <td style={{ padding: '2px 12px 2px 0' }}>Offset</td>
                <td style={{ fontFamily: 'monospace', padding: '2px 12px 2px 0' }}>[{offsetBits - 1}:0]</td>
                <td style={{ fontFamily: 'monospace', padding: '2px 12px 2px 0' }}>{String(state['offset'])} ({offsetBits} bit{offsetBits !== 1 ? 's' : ''})</td>
              </tr>
            </tbody>
          </table>
        ) : (
          <p>No address accessed yet.</p>
        )}
      </section>

      <section>
        <h2>Cache state</h2>
        {cacheSnapshot && (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ borderCollapse: 'collapse', fontSize: '0.875rem' }}>
              <caption className="sr-only">Cache contents at current step</caption>
              <thead>
                <tr>
                  <th scope="col" style={{ padding: '4px 10px 4px 0' }}>Set</th>
                  {Array.from({ length: assoc }, (_, w) => (
                    <th key={w} scope="col" style={{ padding: '4px 10px 4px 0' }}>Way {w}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {cacheSnapshot.map((set, si) => (
                  <tr key={si}>
                    <th scope="row" style={{ fontFamily: 'monospace', padding: '2px 10px 2px 0' }}>{si}</th>
                    {set.map((line, wi) => (
                      <td
                        key={wi}
                        style={{
                          fontFamily: 'monospace', padding: '2px 10px 2px 0',
                          fontWeight: (line.valid && state['index'] === si && state['tag'] === line.tag && result === 'hit') ? 'bold' : 'normal',
                        }}
                        aria-label={line.valid ? `Set ${si} way ${wi}: tag ${line.tag}` : `Set ${si} way ${wi}: empty`}
                      >
                        {line.valid ? `Tag ${line.tag}` : '—'}
                        {line.valid && state['index'] === si && state['tag'] === line.tag && result === 'hit' && (
                          <span aria-hidden="true"> ✓</span>
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section>
        <h2>Running statistics</h2>
        <dl style={{ display: 'grid', gridTemplateColumns: 'auto 1fr', gap: '2px 1rem', fontSize: '0.875rem' }}>
          <dt>Accesses</dt><dd style={{ fontFamily: 'monospace' }}>{String(state['accesses'] ?? 0)}</dd>
          <dt>Hits</dt>    <dd style={{ fontFamily: 'monospace' }}>{String(state['hits'] ?? 0)}</dd>
          <dt>Misses</dt>  <dd style={{ fontFamily: 'monospace' }}>{String(state['misses'] ?? 0)}</dd>
          {state['hit_ratio'] !== null && state['hit_ratio'] !== undefined && (
            <>
              <dt>Hit ratio</dt>
              <dd style={{ fontFamily: 'monospace' }}>{(Number(state['hit_ratio']) * 100).toFixed(1)} %</dd>
            </>
          )}
          {state['aat'] !== null && state['aat'] !== undefined && (
            <>
              <dt>AAT</dt>
              <dd style={{ fontFamily: 'monospace' }}>{Number(state['aat']).toFixed(2)} cycles</dd>
            </>
          )}
        </dl>
        {hitRatio !== null && (
          <p style={{ fontSize: '0.8rem', color: 'var(--color-muted, #666)', marginTop: 4 }}>
            Final AAT = t<sub>hit</sub> + miss_rate × t<sub>miss</sub>{' '}
            = {tHitNum} + {(1 - hitRatio).toFixed(4)} × {tMissNum}{' '}
            = {aat?.toFixed(4)}
          </p>
        )}
      </section>

      <StepBar stepper={stepper} label={step.label} />

      <section>
        <StateTable
          steps={trace.steps}
          columns={COLUMNS}
          current={stepper.step}
          onSelect={stepper.setStep}
          caption="All cache accesses"
        />
      </section>
    </>
  );
}

export const simulator: SimulatorMeta = {
  id: 'cache',
  title: 'Cache simulator',
  unit: 5,
  summary: 'Step through an address trace in a configurable direct-mapped, set-associative or fully associative cache with LRU or FIFO replacement.',
  experiments: [],
  component: CacheSimulator,
};
