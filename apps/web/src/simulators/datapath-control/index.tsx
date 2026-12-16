import { useState } from 'react';
import { cpuTrace } from '../../../../../packages/engines-ts/cpu';
import { StateTable, type StateColumn } from '../shared/StateTable';
import { StepBar } from '../shared/StepBar';
import { useTrace } from '../shared/useTrace';
import { useStepper } from '../shared/useStepper';
import type { SimulatorMeta } from '../types';
import { explain } from './explain';

const REG_NAMES = ['R0', 'R1, R2', 'R3', 'R4', 'R5', 'R6', 'R7'].map((s) =>
  s.replace(', ', ''),
);

const SAMPLES: { label: string; source: string }[] = [
  {
    label: 'Add two numbers',
    source:
      '# Add R0 and R1, store in R2\nMOVI R0, 5\nMOVI R1, 3\nADD R2, R0, R1\nHALT',
  },
  {
    label: 'Conditional branch (count down)',
    source:
      '# Count R0 down to 0\nMOVI R0, 4\nloop:\nMOVI R1, 1\nSUB R0, R0, R1\nBRANCHC NONZERO, loop\nHALT',
  },
  {
    label: 'Memory store and load',
    source:
      '# Store R0 to RAM[10], reload into R1\nMOVI R0, 7\nSTORE R0, 10\nMOVI R0, 0\nLOAD R1, 10\nHALT',
  },
];

const COLUMNS: StateColumn[] = [
  { key: 'pc', label: 'PC' },
  { key: 'stage', label: 'Stage' },
  { key: 'bus_a', label: 'Bus A' },
  { key: 'bus_b', label: 'Bus B' },
  { key: 'bus_c', label: 'Bus C' },
  { key: 'alu_op', label: 'ALU op' },
  { key: 'control', label: 'Control signals' },
];

function DpcSimulator() {
  const [sampleIdx, setSampleIdx] = useState(0);

  const { trace, error } = useTrace(
    () => cpuTrace(SAMPLES[sampleIdx].source, 'A', false),
    [sampleIdx],
  );

  const stepper = useStepper(trace?.steps.length ?? 0);
  const step = trace?.steps[stepper.step] ?? trace?.steps[0];
  const st = (step?.state ?? {}) as Record<string, unknown>;

  return (
    <>
      <h1>Datapath &amp; Control — Fetch-Decode-Execute</h1>
      <p>
        Watch a 4-bit Harvard CPU execute instructions across its multiple-bus
        datapath. See the PC, instruction register, register file, ALU, and
        memory interact through buses A, B, and C. Observe control signals,
        pipeline hazards, and the difference between hardwired and
        microprogrammed control.
      </p>

      <section>
        <div className="controls">
          <label>
            Program
            <select
              value={sampleIdx}
              onChange={(e) => {
                setSampleIdx(Number(e.target.value));
                stepper.reset();
              }}
            >
              {SAMPLES.map((s, i) => (
                <option key={i} value={i}>
                  {s.label}
                </option>
              ))}
            </select>
          </label>
        </div>

        {error && <p className="sim-error" role="alert">{error}</p>}

        {trace && step && (
          <>
            <div className="why" aria-live="polite">
              <strong>{step.label}</strong>
              <p>{explain[step.explanation_key ?? ''] ?? ''}</p>
              <p className="sim-result">
                PC: <code>{String(st.pc ?? '')}</code> ·{' '}
                Stage: <code>{String(st.stage ?? '')}</code> · Bus A:{' '}
                <code>{String(st.bus_a ?? '')}</code> · Bus B:{' '}
                <code>{String(st.bus_b ?? '')}</code> · Bus C:{' '}
                <code>{String(st.bus_c ?? '')}</code>
              </p>
              <p className="sim-result">
                ALU op: <code>{String(st.alu_op ?? '')}</code> · Control:{' '}
                <code>{String(st.control ?? '')}</code>
              </p>
            </div>

            <StepBar stepper={stepper} label={step.label} />

            <StateTable
              caption="Datapath state by cycle"
              steps={trace.steps}
              columns={COLUMNS}
              current={stepper.step}
              onSelect={stepper.setStep}
            />
          </>
        )}
      </section>
    </>
  );
}

export const simulator: SimulatorMeta = {
  id: 'datapath-control',
  title: 'Datapath & Control',
  unit: 4,
  summary:
    'Fetch-decode-execute on a multiple-bus datapath with control signals, pipeline hazards, and hardwired vs microprogrammed control.',
  experiments: [8, 9, 10],
  component: DpcSimulator,
};
