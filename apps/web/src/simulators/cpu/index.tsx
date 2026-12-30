import { useState } from 'react';
import { apiFetch } from '../../api/http';
import isaProfiles from '../../../../../content/seed/isa-profiles.json';
import { cpuTrace } from '../../../../../packages/engines-ts/cpu';
import { RegisterRows, type RegisterRow } from '../shared/RegisterRows';
import { StateTable, type StateColumn } from '../shared/StateTable';
import { StepBar } from '../shared/StepBar';
import { useTrace } from '../shared/useTrace';
import { useStepper } from '../shared/useStepper';
import type { SimulatorMeta } from '../types';
import { explain } from './explain';

// Existing practice examples, separate from the manual.
const SAMPLES: { label: string; source: string; profileId: string }[] = [
  {
    label: 'Program 1 – Add two numbers',
    profileId: 'manual-profile-a',
    source:
      'MOV #5, R0\nMOV #3, R1\nADD R0, R1, R2\nHALT',
  },
  {
    label: 'Program 2 – Bitwise NOT and XOR',
    profileId: 'manual-profile-a',
    source:
      'MOV #9, R0\nNOT R0, R2\nMOV #6, R1\nXOR R0, R1, R3\nHALT',
  },
  {
    label: 'Program 3 – Conditional branch (count down)',
    profileId: 'legacy-b',
    source:
      '# Count R0 down to 0\nMOVI R0, 4\nloop:\nMOVI R1, 1\nSUB R0, R0, R1\nBRANCHC NONZERO, loop\nHALT',
  },
  {
    label: 'Program 4 – Memory store and load',
    profileId: 'legacy-b',
    source:
      '# Store R0 to RAM[10], reload into R1\nMOVI R0, 7\nSTORE R0, 10\nMOVI R0, 0\nLOAD R1, 10\nHALT',
  },
];

const REG_NAMES = ['R0', 'R1', 'R2', 'R3', 'R4', 'R5', 'R6', 'R7'];

const COLUMNS: StateColumn[] = [
  { key: 'pc',       label: 'PC' },
  { key: 'instr_hex', label: 'Instr (hex)' },
  { key: 'zero',     label: 'Z' },
  { key: 'carry',    label: 'C' },
];

function CpuSimulator() {
  const [source, setSource]       = useState(SAMPLES[0].source);
  const [profileId, setProfileId] = useState<string>(SAMPLES[0].profileId);
  const [orEnabled, setOrEnabled] = useState(false);
  const [maxSteps, setMaxSteps]   = useState(128);
  const [sampleIdx, setSampleIdx] = useState(0);
  const [conformanceResult, setConformanceResult] = useState<{ ok: boolean; message: string } | null>(null);
  const [checking, setChecking] = useState(false);

  const profile = profileId === 'manual-profile-a' ? 'RVCE' : profileId === 'legacy-b' ? 'B' : 'A';

  const { trace, error } = useTrace(
    () => cpuTrace(source, profile, orEnabled, maxSteps, null),
    [source, profile, orEnabled, maxSteps],
  );

  const stepper = useStepper(trace?.steps.length ?? 1);
  if (!trace) return <p className="sim-error" role="alert">{error}</p>;

  const step  = trace.steps[stepper.step];
  const state = step.state as Record<string, unknown>;
  const regs  = state['regs'] as string[];
  const changed = step.changed;

  function loadSample(idx: number) {
    const s = SAMPLES[idx];
    setSampleIdx(idx);
    setSource(s.source);
    setProfileId(s.profileId);
    setConformanceResult(null);
    stepper.reset();
  }

  async function runConformanceCheck() {
    if (!trace || error) return;
    const finalRegs = trace.steps.at(-1)!.state['regs'] as string[];
    setChecking(true);
    setConformanceResult(null);
    try {
      const response = await apiFetch('/api/practice/check/cpu', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          spec: {
            source,
            profile,
            or_enabled: orEnabled,
            max_steps: maxSteps,
            initial_ram: [],
            check: 'registers',
          },
          answer: Object.fromEntries(finalRegs.map((v, i) => [`R${i}`, v])),
        }),
      });
      if (response.ok) {
        const result = await response.json();
        setConformanceResult({
          ok: result.correct,
          message: result.correct
            ? 'Conformance check passed — registers match reference execution.'
            : `Conformance check failed: ${result.error_category ?? 'unknown error'} (partial credit: ${(result.partial_credit ?? 0) * 100}%)`,
        });
      } else {
        setConformanceResult({ ok: false, message: `Server error: ${response.status}` });
      }
    } catch {
      setConformanceResult({ ok: false, message: 'Conformance endpoint not available — using local trace only.' });
    } finally {
      setChecking(false);
    }
  }

  const regRows: RegisterRow[] = REG_NAMES.map((name, i) => ({
    name,
    bits: regs[i] ?? '0',
    changed: changed.includes('regs'),
  }));

  const decode = state['decode'] as Record<string, unknown> | undefined;
  const busA   = state['bus_a'] as string | undefined;
  const busB   = state['bus_b'] as string | undefined;
  const busC   = state['bus_c'] as string | undefined;

  // Machine code encoding — clearly labelled as one possible encoding
  const instrBin = state['instr'] as string | undefined;
  const instrHex = state['instr_hex'] as string | undefined;


  return (
    <>
      <h1>CPU stepper</h1>
      <p>
        Step a 4-bit Harvard-architecture CPU through fetch, decode and execute.
        Registers are R0–R7 (4-bit), ROM is 1024×16 and RAM is 256×4.
        ISA profiles are loaded from <code>content/seed/isa-profiles.json</code>.
      </p>

      <section>
        <div className="controls">
          <label>
            Sample program
            <select
              value={sampleIdx}
              onChange={(e) => loadSample(Number(e.target.value))}
            >
              {SAMPLES.map((s, i) => (
                <option key={i} value={i}>{s.label}</option>
              ))}
            </select>
          </label>
          {isaProfiles.length > 0 && (
            <label>
              ISA profile
              <select
                value={profileId}
                onChange={(e) => { setProfileId(e.target.value); setConformanceResult(null); stepper.reset(); }}
              >
                {isaProfiles.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.id} — {p.instructions.join(', ')}{p.optional_instructions.OR ? ' + OR' : ''}
                  </option>
                ))}
                <option value="legacy-a">Legacy A (destination first)</option>
                <option value="legacy-b">Extended B (destination first)</option>
              </select>
            </label>
          )}
          <label>
            <input
              type="checkbox"
              checked={orEnabled}
              onChange={(e) => { setOrEnabled(e.target.checked); setConformanceResult(null); stepper.reset(); }}
            />
            {' '}Enable OR instruction (profile flag)
          </label>
          <label>
            Max steps
            <input
              type="number"
              min={1}
              max={512}
              value={maxSteps}
              onChange={(e) => { setMaxSteps(Number(e.target.value)); setConformanceResult(null); stepper.reset(); }}
              style={{ width: 70 }}
            />
          </label>
          <button
            type="button"
            onClick={runConformanceCheck}
            disabled={checking || Boolean(error)}
            style={{ padding: '6px 12px', marginLeft: '0.5rem', cursor: checking ? 'not-allowed' : 'pointer' }}
          >
            {checking ? 'Checking…' : 'Run conformance check'}
          </button>
        </div>

        {conformanceResult && (
          <div style={{
            marginTop: '0.5rem', padding: '10px', borderRadius: 4,
            background: conformanceResult.ok ? 'var(--success-bg)' : 'var(--danger-bg)',
            color: conformanceResult.ok ? 'var(--success-text)' : 'var(--danger-text)',
            borderLeft: `4px solid ${conformanceResult.ok ? 'var(--success-border)' : 'var(--danger-border)'}`,
          }}>
            <strong>{conformanceResult.ok ? 'Conformance passed' : 'Conformance failed'}</strong>
            <p style={{ margin: '4px 0 0', fontSize: '0.85rem' }}>{conformanceResult.message}</p>
          </div>
        )}

        <label style={{ display: 'block', marginBottom: '0.5rem' }}>
          Assembly source {profile === 'RVCE' ? '(destination last, #0 to #F, semicolon comments)' : '(destination first, MOVI, # comments)'}
          <textarea
            value={source}
            rows={8}
            style={{ display: 'block', width: '100%', fontFamily: 'IBM Plex Mono, monospace', fontSize: '0.875rem' }}
            aria-label="Assembly source code"
            onChange={(e) => { setSource(e.target.value); setConformanceResult(null); stepper.reset(); }}
            spellCheck={false}
          />
        </label>

        {error && <p className="sim-error" role="alert">{error}</p>}

        <p className="why">
          <strong>{step.label}</strong>
          {' — '}{explain[step.explanation_key]}
          {step.note ? ` ${step.note}` : ''}
        </p>
      </section>

      <section>
        <h2>Datapath buses and registers</h2>
        <div style={{ display: 'flex', gap: '2rem', flexWrap: 'wrap' }}>
          <div style={{ minWidth: 220 }}>
            <RegisterRows rows={regRows} caption="Registers R0–R7" />
          </div>
          <table style={{ fontSize: '0.875rem', borderCollapse: 'collapse' }}>
            <caption style={{ textAlign: 'left', fontWeight: 'bold' }}>Datapath signals</caption>
            <tbody>
              <tr>
                <th scope="row" style={{ paddingRight: 12 }}>PC</th>
                <td style={{ fontFamily: 'monospace' }}>{String(state['pc'])}</td>
              </tr>
              {busA !== undefined && (
                <tr>
                  <th scope="row" style={{ paddingRight: 12 }}>Bus A</th>
                  <td style={{ fontFamily: 'monospace' }} aria-label={`Bus A: ${busA}`}>{busA}</td>
                </tr>
              )}
              {busB !== undefined && (
                <tr>
                  <th scope="row" style={{ paddingRight: 12 }}>Bus B</th>
                  <td style={{ fontFamily: 'monospace' }} aria-label={`Bus B: ${busB}`}>{busB}</td>
                </tr>
              )}
              {busC !== undefined && (
                <tr>
                  <th scope="row" style={{ paddingRight: 12 }}>Bus C</th>
                  <td style={{ fontFamily: 'monospace' }} aria-label={`Bus C: ${busC}`}>{busC}</td>
                </tr>
              )}
              <tr>
                <th scope="row" style={{ paddingRight: 12 }}>Zero flag</th>
                <td aria-label={`Zero flag: ${String(state['zero'])}`}>
                  {String(state['zero']) === 'true' ? '1 (set)' : '0 (clear)'}
                </td>
              </tr>
              <tr>
                <th scope="row" style={{ paddingRight: 12 }}>Carry flag</th>
                <td aria-label={`Carry flag: ${String(state['carry'])}`}>
                  {String(state['carry']) === 'true' ? '1 (set)' : '0 (clear)'}
                </td>
              </tr>
              <tr>
                <th scope="row" style={{ paddingRight: 12 }}>7-seg display (R0)</th>
                <td style={{ fontFamily: 'monospace', fontSize: '1.2rem' }}>{String(state['display'])}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      {decode && (
        <section>
          <h2>Decoded instruction</h2>
          <table style={{ fontSize: '0.875rem', borderCollapse: 'collapse' }}>
            <tbody>
              <tr>
                <th scope="row" style={{ paddingRight: 12 }}>Mnemonic</th>
                <td style={{ fontFamily: 'monospace' }}>{String((decode as Record<string,unknown>)['name'])}</td>
              </tr>
              <tr>
                <th scope="row" style={{ paddingRight: 12 }}>Opcode</th>
                <td style={{ fontFamily: 'monospace' }}>{String((decode as Record<string,unknown>)['opcode'])}<sub> (4-bit field [15:12])</sub></td>
              </tr>
            </tbody>
          </table>
          {instrBin && (
            <details style={{ marginTop: '0.5rem' }}>
              <summary style={{ cursor: 'pointer', fontSize: '0.875rem' }}>
                One possible 16-bit encoding (not an official standard)
              </summary>
              <p style={{ fontFamily: 'IBM Plex Mono, monospace', fontSize: '0.875rem', margin: '4px 0' }}>
                Binary: <strong>{instrBin}</strong> &nbsp; Hex: <strong>{instrHex}</strong>
              </p>
              <p style={{ fontSize: '0.8rem', color: 'var(--color-muted, #666)' }}>
                This is one illustrative encoding. Real CPUs may use different field widths and conventions.
              </p>
            </details>
          )}
        </section>
      )}

      <section>
        <h2>RAM (non-zero cells)</h2>
        {(() => {
          const ram = state['ram'] as string[];
          const nonZero = ram.map((v, i) => [i, v] as [number, string]).filter(([, v]) => v !== '0');
          if (nonZero.length === 0) return <p>All RAM cells are 0.</p>;
          return (
            <table style={{ fontSize: '0.875rem', borderCollapse: 'collapse' }}>
              <thead>
                <tr>
                  <th scope="col" style={{ padding: '2px 10px 2px 0' }}>Address</th>
                  <th scope="col" style={{ padding: '2px 10px 2px 0' }}>Value (hex)</th>
                </tr>
              </thead>
              <tbody>
                {nonZero.map(([addr, val]) => (
                  <tr key={addr}>
                    <td style={{ fontFamily: 'monospace', padding: '2px 10px 2px 0' }}>{addr}</td>
                    <td style={{ fontFamily: 'monospace', padding: '2px 10px 2px 0' }}>{val}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          );
        })()}
      </section>

      <StepBar stepper={stepper} label={step.label} />

      <section>
        <StateTable
          steps={trace.steps}
          columns={COLUMNS}
          current={stepper.step}
          onSelect={stepper.setStep}
          caption="All execution steps"
        />
      </section>
    </>
  );
}

export const simulator: SimulatorMeta = {
  id: 'cpu',
  title: 'CPU Stepper',
  unit: 4,
  summary: 'Step a 4-bit Harvard CPU through fetch, decode and execute, watching buses, registers and RAM change at each cycle. ISA profiles load from content/seed/isa-profiles.json.',
  experiments: [8, 9, 10],
  component: CpuSimulator,
};
