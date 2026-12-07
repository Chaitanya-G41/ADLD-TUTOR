import { useState } from 'react';
import { multiplyTrace, type MultiplyMethod } from '../../../../../packages/engines-ts/multiply';
import { RegisterRows, type RegisterRow } from '../shared/RegisterRows';
import { StateTable, type StateColumn } from '../shared/StateTable';
import { StepBar } from '../shared/StepBar';
import { parseWhole, useTrace } from '../shared/useTrace';
import { useStepper } from '../shared/useStepper';
import type { SimulatorMeta } from '../types';
import { explain } from './explain';

const METHODS: { value: MultiplyMethod; label: string }[] = [
  { value: 'unsigned', label: 'Unsigned shift-and-add' },
  { value: 'booth', label: 'Signed, Booth radix-2' },
  { value: 'bitpair', label: 'Signed, bit-pair recoding' },
];

const COLUMNS: Record<MultiplyMethod, StateColumn[]> = {
  unsigned: [{ key: 'C', label: 'C' }, { key: 'A', label: 'A' }, { key: 'Q', label: 'Q' }],
  booth: [{ key: 'A', label: 'A' }, { key: 'Q', label: 'Q' }, { key: 'Q_1', label: 'Q-1' }],
  bitpair: [{ key: 'recoded', label: 'Digits' }, { key: 'partial', label: 'Partial product' }, { key: 'P', label: 'Total P' }],
};

function MultiplySimulator() {
  const [method, setMethod] = useState<MultiplyMethod>('booth');
  const [width, setWidth] = useState(4);
  const [a, setA] = useState('3');
  const [b, setB] = useState('-2');

  const mValue = parseWhole(a);
  const qValue = parseWhole(b);
  const { trace, error } = useTrace(() => {
    if (mValue === null || qValue === null) throw new Error('Enter whole numbers for both operands.');
    return multiplyTrace(mValue, qValue, method, width);
  }, [mValue, qValue, method, width]);
  const stepper = useStepper(trace?.steps.length ?? 1);
  if (!trace) return <p className="sim-error">{error}</p>;
  const step = trace.steps[stepper.step];
  const s = step.state as Record<string, string | number | number[] | null>;
  const changed = (key: string) => step.changed.includes(key);

  const rows: RegisterRow[] = [{ name: 'M', bits: String(s.M) }];
  if (method === 'unsigned') rows.push({ name: 'C', bits: String(s.C), changed: changed('C') });
  if (method === 'bitpair') {
    rows.push({ name: 'Q', bits: String(s.Q) });
    if (s.partial !== null) rows.push({ name: 'Partial', bits: String(s.partial), changed: changed('partial') });
    rows.push({ name: 'P', bits: String(s.P), changed: changed('P') });
  } else {
    rows.push({ name: 'A', bits: String(s.A), changed: changed('A') });
    rows.push({ name: 'Q', bits: String(s.Q), changed: changed('Q') });
    if (method === 'booth') rows.push({ name: 'Q-1', bits: String(s.Q_1), changed: changed('Q_1') });
  }

  function change(setter: (v: string) => void, value: string) {
    setter(value);
    stepper.reset();
  }

  return (
    <>
      <h1>Multiplication, step by step</h1>
      <p>Watch the registers while the hardware multiplies. Change a number or a method and the whole run is worked out again.</p>
      <section>
        <div className="controls">
          <label>
            Method
            <select value={method} onChange={(e) => { setMethod(e.target.value as MultiplyMethod); setWidth(method === 'bitpair' && width % 2 ? width + 1 : width); stepper.reset(); }}>
              {METHODS.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
            </select>
          </label>
          <label>
            Bits
            <select value={width} onChange={(e) => change((v) => setWidth(Number(v)), e.target.value)}>
              {[2, 4, 6, 8].map((w) => <option key={w} value={w}>{w}</option>)}
            </select>
          </label>
          <label>
            Multiplicand (M)
            <input value={a} inputMode="numeric" onChange={(e) => change(setA, e.target.value)} />
          </label>
          <label>
            Multiplier (Q)
            <input value={b} inputMode="numeric" onChange={(e) => change(setB, e.target.value)} />
          </label>
        </div>
        {error && <p className="sim-error" role="alert">{error}</p>}
        <p className="why"><strong>{step.label}</strong>{explain[step.explanation_key]}{step.note ? ` ${step.note}` : ''}</p>
        <RegisterRows rows={rows} caption="Registers at this step" />
        {s.product !== null && <p className="sim-result" role="status">Product: <code>{String(s.product)}</code></p>}
        <StepBar stepper={stepper} label={step.label} />
        <StateTable steps={trace.steps} columns={COLUMNS[method]} current={stepper.step} onSelect={stepper.setStep} caption="Every step" />
      </section>
    </>
  );
}

export const simulator: SimulatorMeta = {
  id: 'multiply',
  title: 'Multiplication',
  unit: 1,
  summary: 'Shift-and-add, Booth and bit-pair recoding, with every register shown at every step.',
  component: MultiplySimulator,
};
