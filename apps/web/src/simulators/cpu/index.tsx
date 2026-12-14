import { useState } from 'react';
import { cpuTrace } from '../../../../../packages/engines-ts/cpu';
import { RegisterRows, type RegisterRow } from '../shared/RegisterRows';
import { StateTable, type StateColumn } from '../shared/StateTable';
import { StepBar } from '../shared/StepBar';
import { useTrace } from '../shared/useTrace';
import { useStepper } from '../shared/useStepper';
import type { SimulatorMeta } from '../types';
import { explain } from './explain';

// ---------------------------------------------------------------------------
// Sample programs from the RVCE lab manual (original wording, not copied text)
// ---------------------------------------------------------------------------
const SAMPLES: { label: string; source: string; profile: 'A' | 'B' }[] = [
  {
    label: 'Program 1 – Add two numbers',
    profile: 'A',
    source:
      '# Add R0 and R1, store in R2\nMOVI R0, 5\nMOVI R1, 3\nADD R2, R0, R1\nHALT',
  },
  {
    label: 'Program 2 – Bitwise NOT and XOR',
    profile: 'A',
    source:
      '# Compute ~R0 and R0 XOR R1\nMOVI R0, 9\nNOT R2, R0\nMOVI R1, 6\nXOR R3, R0, R1\nHALT',
  },
  {
    label: 'Program 3 – Conditional branch (count down)',
    profile: 'B',
    source:
      '# Count R0 down to 0\nMOVI R0, 4\nloop:\nMOVI R1, 1\nSUB R0, R0, R1\nBRANCHC NONZERO, loop\nHALT',
  },
  {
    label: 'Program 4 – Memory store and load',
    profile: 'B',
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
  const [profile, setProfile]     = useState<'A' | 'B'>(SAMPLES[0].profile);
  const [orEnabled, setOrEnabled] = useState(false);
  const [maxSteps, setMaxSteps]   = useState(128);
  const [sampleIdx, setSampleIdx] = useState(0);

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
    setProfile(s.profile);
    stepper.reset();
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
          <label>
            ISA profile
            <select
              value={profile}
              onChange={(e) => { setProfile(e.target.value as 'A' | 'B'); stepper.reset(); }}
            >
              <option value="A">Profile A (MOV ADD SUB AND XOR NOT)</option>
              <option value="B">Profile B (adds LOAD STORE BRANCH BRANCHC)</option>
            </select>
          </label>
          <label>
            <input
              type="checkbox"
              checked={orEnabled}
              onChange={(e) => { setOrEnabled(e.target.checked); stepper.reset(); }}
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
              onChange={(e) => { setMaxSteps(Number(e.target.value)); stepper.reset(); }}
              style={{ width: 70 }}
            />
          </label>
        </div>

        <label style={{ display: 'block', marginBottom: '0.5rem' }}>
          Assembly source
          <textarea
            value={source}
            rows={8}
            style={{ display: 'block', width: '100%', fontFamily: 'IBM Plex Mono, monospace', fontSize: '0.875rem' }}
            aria-label="Assembly source code"
            onChange={(e) => { setSource(e.target.value); stepper.reset(); }}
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
  summary: 'Step a 4-bit Harvard CPU through fetch, decode and execute, watching buses, registers and RAM change at each cycle.',
  experiments: [8, 9, 10],
  component: CpuSimulator,
};
