import { useState } from 'react';
import { divideTrace, type DivideMethod } from '../../../../../packages/engines-ts/divide';
import { RegisterRows, type RegisterRow } from '../shared/RegisterRows';
import { StateTable } from '../shared/StateTable';
import { StepBar } from '../shared/StepBar';
import { parseWhole, useTrace } from '../shared/useTrace';
import { useStepper } from '../shared/useStepper';
import type { SimulatorMeta } from '../types';
import { explain } from './explain';

function DivideSimulator() {
  const [method, setMethod] = useState<DivideMethod>('restoring');
  const [width, setWidth] = useState(4);
  const [dividend, setDividend] = useState('8');
  const [divisor, setDivisor] = useState('3');

  const n = parseWhole(dividend);
  const d = parseWhole(divisor);
  const { trace, error } = useTrace(() => {
    if (n === null || d === null) throw new Error('Enter whole numbers for both the dividend and the divisor.');
    return divideTrace(n, d, method, width);
  }, [n, d, method, width]);
  const stepper = useStepper(trace?.steps.length ?? 1);
  if (!trace) return <p className="sim-error">{error}</p>;
  const step = trace.steps[stepper.step];
  const s = step.state as Record<string, string | number | null>;
  const rows: RegisterRow[] = [
    { name: 'M', bits: String(s.M) },
    { name: 'A', bits: String(s.A), changed: step.changed.includes('A') },
    { name: 'Q', bits: String(s.Q), changed: step.changed.includes('Q') },
  ];
  const change = (setter: (v: string) => void, value: string) => {
    setter(value);
    stepper.reset();
  };

  return (
    <>
      <h1>Division, step by step</h1>
      <p>Follow the partial remainder A and the quotient bits filling Q. Try restoring and non-restoring on the same numbers to compare them.</p>
      <section>
        <div className="controls">
          <label>
            Method
            <select value={method} onChange={(e) => { setMethod(e.target.value as DivideMethod); stepper.reset(); }}>
              <option value="restoring">Restoring</option>
              <option value="nonrestoring">Non-restoring</option>
            </select>
          </label>
          <label>
            Bits
            <select value={width} onChange={(e) => change((v) => setWidth(Number(v)), e.target.value)}>
              {[2, 3, 4, 5, 6, 8].map((w) => <option key={w} value={w}>{w}</option>)}
            </select>
          </label>
          <label>
            Dividend (Q)
            <input value={dividend} inputMode="numeric" onChange={(e) => change(setDividend, e.target.value)} />
          </label>
          <label>
            Divisor (M)
            <input value={divisor} inputMode="numeric" onChange={(e) => change(setDivisor, e.target.value)} />
          </label>
        </div>
        {error && <p className="sim-error" role="alert">{error}</p>}
        <p className="why"><strong>{step.label}</strong>{explain[step.explanation_key]}{step.note ? ` ${step.note}` : ''}</p>
        <RegisterRows rows={rows} caption="Registers at this step" />
        {s.quotient !== null && <p className="sim-result" role="status">Quotient: <code>{String(s.quotient)}</code>, remainder: <code>{String(s.remainder)}</code></p>}
        <StepBar stepper={stepper} label={step.label} />
        <StateTable steps={trace.steps} columns={[{ key: 'A', label: 'A' }, { key: 'Q', label: 'Q' }]} current={stepper.step} onSelect={stepper.setStep} caption="Every step" />
      </section>
    </>
  );
}

export const simulator: SimulatorMeta = {
  id: 'divide',
  title: 'Division',
  unit: 1,
  summary: 'Restoring and non-restoring division with the partial remainder shown at every step.',
  component: DivideSimulator,
};
