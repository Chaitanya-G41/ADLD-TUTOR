import { useState } from 'react';
import { radixTrace, signedArithTrace } from '../../../../../packages/engines-ts/intarith';
import { RegisterRows } from '../shared/RegisterRows';
import { StateTable } from '../shared/StateTable';
import { StepBar } from '../shared/StepBar';
import { parseWhole, useTrace } from '../shared/useTrace';
import { useStepper } from '../shared/useStepper';
import type { SimulatorMeta } from '../types';
import { explain } from './explain';

function Signed() {
  const [a, setA] = useState('7');
  const [b, setB] = useState('1');
  const [op, setOp] = useState<'add' | 'sub'>('add');
  const [width, setWidth] = useState(4);
  const x = parseWhole(a);
  const y = parseWhole(b);
  const { trace, error } = useTrace(() => {
    if (x === null || y === null) throw new Error('Enter whole numbers for A and B.');
    return signedArithTrace(x, y, op, width);
  }, [x, y, op, width]);
  const stepper = useStepper(trace?.steps.length ?? 1);
  if (!trace) return <p className="sim-error">{error}</p>;
  const step = trace.steps[stepper.step];
  const s = step.state as Record<string, string | number | boolean | null>;
  const changed = (key: string) => step.changed.includes(key);
  const rows = [
    { name: 'Carry in', bits: String(s.carries), changed: changed('carries') },
    { name: 'A', bits: String(s.A) },
    { name: op === 'sub' && s.carry_in === 1 ? '\u223cB' : 'B', bits: String(s.B), changed: changed('B') },
    { name: 'Sum', bits: String(s.sum), changed: changed('sum') },
  ];
  const reset = (setter: (v: string) => void, value: string) => { setter(value); stepper.reset(); };
  return (
    <>
      <div className="controls">
        <label>
          A
          <input value={a} inputMode="numeric" onChange={(e) => reset(setA, e.target.value)} />
        </label>
        <label>
          Operation
          <select value={op} onChange={(e) => { setOp(e.target.value as 'add' | 'sub'); stepper.reset(); }}>
            <option value="add">A + B</option>
            <option value="sub">A {'\u2212'} B</option>
          </select>
        </label>
        <label>
          B
          <input value={b} inputMode="numeric" onChange={(e) => reset(setB, e.target.value)} />
        </label>
        <label>
          Bits
          <select value={width} onChange={(e) => { setWidth(Number(e.target.value)); stepper.reset(); }}>
            {[3, 4, 5, 6, 8].map((w) => <option key={w} value={w}>{w}</option>)}
          </select>
        </label>
      </div>
      {error && <p className="sim-error" role="alert">{error}</p>}
      <p className="why"><strong>{step.label}</strong>{explain[step.explanation_key]}{step.note ? ` ${step.note}` : ''}</p>
      <RegisterRows rows={rows} caption="The addition, column by column" />
      {s.overflow !== null && (
        <p className="sim-result" role="status">
          Result: <code>{String(s.result)}</code> (<code>{String(s.sum)}</code>). Overflow: <strong>{s.overflow ? 'yes, the true answer does not fit in ' + width + ' bits' : 'no'}</strong>
        </p>
      )}
      <StepBar stepper={stepper} label={step.label} />
      <StateTable steps={trace.steps} columns={[{ key: 'B', label: 'B' }, { key: 'carries', label: 'Carries' }, { key: 'sum', label: 'Sum' }, { key: 'overflow', label: 'Overflow' }]} current={stepper.step} onSelect={stepper.setStep} caption="Every step" />
    </>
  );
}

function Radix() {
  const [value, setValue] = useState('25');
  const [from, setFrom] = useState(10);
  const [to, setTo] = useState(2);
  const { trace, error } = useTrace(() => radixTrace(value, from, to), [value, from, to]);
  const stepper = useStepper(trace?.steps.length ?? 1);
  if (!trace) return <p className="sim-error">{error}</p>;
  const step = trace.steps[stepper.step];
  const s = step.state as Record<string, string | number | null>;
  const bases = [2, 8, 10, 16];
  return (
    <>
      <div className="controls">
        <label>
          Number
          <input value={value} spellCheck={false} onChange={(e) => { setValue(e.target.value.toUpperCase()); stepper.reset(); }} />
        </label>
        <label>
          From base
          <select value={from} onChange={(e) => { setFrom(Number(e.target.value)); stepper.reset(); }}>
            {bases.map((b) => <option key={b} value={b}>{b}</option>)}
          </select>
        </label>
        <label>
          To base
          <select value={to} onChange={(e) => { setTo(Number(e.target.value)); stepper.reset(); }}>
            {bases.map((b) => <option key={b} value={b}>{b}</option>)}
          </select>
        </label>
      </div>
      {error && <p className="sim-error" role="alert">{error}</p>}
      <p className="why"><strong>{step.label}</strong>{explain[step.explanation_key]}</p>
      <RegisterRows rows={[{ name: 'Digits', bits: s.digits === '' ? '_' : String(s.digits), changed: step.changed.includes('digits') }]} caption="Digits collected so far" />
      {s.result !== null && <p className="sim-result" role="status"><code>{value}</code> in base {from} is <code>{String(s.result)}</code> in base {to}.</p>}
      <StepBar stepper={stepper} label={step.label} />
      <StateTable steps={trace.steps} columns={[{ key: 'quotient', label: 'Quotient' }, { key: 'remainder', label: 'Remainder' }, { key: 'digits', label: 'Digits so far' }]} current={stepper.step} onSelect={stepper.setStep} caption="Every step" />
    </>
  );
}

function IntarithSimulator() {
  const [mode, setMode] = useState<'signed' | 'radix'>('signed');
  return (
    <>
      <h1>Number tools</h1>
      <p>Add and subtract signed numbers one column at a time and catch overflow, or convert a number between bases.</p>
      <div className="tabs" role="group" aria-label="Tool">
        <button type="button" aria-pressed={mode === 'signed'} onClick={() => setMode('signed')}>Signed add and subtract</button>
        <button type="button" aria-pressed={mode === 'radix'} onClick={() => setMode('radix')}>Convert between bases</button>
      </div>
      <section>{mode === 'signed' ? <Signed /> : <Radix />}</section>
    </>
  );
}

export const simulator: SimulatorMeta = {
  id: 'intarith',
  title: 'Number tools',
  unit: 1,
  summary: 'Two\u2019s complement addition and subtraction with overflow, and conversion between bases.',
  experiments: [1],
  component: IntarithSimulator,
};
