import { useState } from 'react';
import { addersTrace, type AdderType } from '../../../../../packages/engines-ts/adders';
import { RegisterRows, type RegisterRow } from '../shared/RegisterRows';
import { StateTable, type StateColumn } from '../shared/StateTable';
import { StepBar } from '../shared/StepBar';
import { useStepper } from '../shared/useStepper';
import { useTrace } from '../shared/useTrace';
import type { SimulatorMeta } from '../types';
import { explain } from './explain';

const COLUMNS: StateColumn[] = [
  { key: 'sum', label: 'Sum' },
  { key: 'cout', label: 'Cout' },
  { key: 'gate_delay', label: 'Delay' },
];

function AddersSimulator() {
  const [aVal, setAVal] = useState(10);
  const [bVal, setBVal] = useState(6);
  const [cin, setCin] = useState(0);
  const [adder, setAdder] = useState<AdderType>('compare');

  const { trace, error } = useTrace(() => addersTrace(aVal, bVal, cin, adder), [aVal, bVal, cin, adder]);
  const stepper = useStepper(trace?.steps.length ?? 0);
  const step = trace?.steps[stepper.step] ?? trace?.steps[0];
  const st = (step?.state ?? {}) as Record<string, unknown>;
  const changed = step?.changed ?? [];
  const has = (k: string) => changed.includes(k);

  const rows: RegisterRow[] = [
    { name: 'A', bits: String(st.A ?? ''), changed: has('A') },
    { name: 'B', bits: String(st.B ?? ''), changed: has('B') },
    { name: 'Sum', bits: String(st.sum ?? '0000'), changed: has('sum') },
    { name: 'Cout', bits: String(st.cout ?? '0'), changed: has('cout') },
  ];
  if (Array.isArray(st.G)) {
    rows.push({ name: 'G (3..0)', bits: [...st.G].reverse().join(''), changed: has('G') });
  }
  if (Array.isArray(st.P)) {
    rows.push({ name: 'P (3..0)', bits: [...st.P].reverse().join(''), changed: has('P') });
  }

  return (
    <>
      <h1>Ripple-carry vs carry-lookahead adders</h1>
      <p>Compare sequential carry propagation (9 gate delays) with parallel generate/propagate lookahead (4 gate delays).</p>

      <section>
        <div className="controls">
          <label>
            Mode
            <select value={adder} onChange={(e) => { setAdder(e.target.value as AdderType); stepper.reset(); }}>
              <option value="rca">Ripple-carry (RCA)</option>
              <option value="cla">Carry-lookahead (CLA)</option>
              <option value="compare">Compare RCA vs CLA</option>
            </select>
          </label>
          <label>
            A (0–15)
            <input type="number" min={0} max={15} value={aVal} onChange={(e) => { setAVal(Number(e.target.value)); stepper.reset(); }} />
          </label>
          <label>
            B (0–15)
            <input type="number" min={0} max={15} value={bVal} onChange={(e) => { setBVal(Number(e.target.value)); stepper.reset(); }} />
          </label>
          <label>
            Cin
            <select value={cin} onChange={(e) => { setCin(Number(e.target.value)); stepper.reset(); }}>
              <option value={0}>0</option>
              <option value={1}>1</option>
            </select>
          </label>
        </div>

        {error && <p className="sim-error" role="alert">{error}</p>}

        {trace && step && (
          <>
            <RegisterRows rows={rows} caption="Adder registers" />

            <div className="why" aria-live="polite">
              <strong>{step.label}</strong>
              <p>{explain[step.explanation_key] ?? ''}</p>
              {st.rca_delay !== undefined && st.cla_delay !== undefined && (
                <p className="sim-result">
                  Delay comparison: RCA = <code>{String(st.rca_delay)}</code> gate delays vs CLA = <code>{String(st.cla_delay)}</code> gate delays
                </p>
              )}
            </div>

            <StepBar stepper={stepper} label={step.label} />

            <StateTable
              caption="Adder steps"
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
  id: 'adders',
  title: 'Ripple vs carry-lookahead adders',
  unit: 2,
  summary: 'Step through 4-bit ripple-carry and carry-lookahead (G/P) addition and compare gate delays.',
  experiments: [1, 11],
  component: AddersSimulator,
};
