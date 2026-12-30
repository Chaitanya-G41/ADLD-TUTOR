import { useState } from 'react';
import { flipflopTrace } from '../../../../../packages/engines-ts/flipflop';
import { RegisterRows, type RegisterRow } from '../shared/RegisterRows';
import { StateTable, type StateColumn } from '../shared/StateTable';
import { StepBar } from '../shared/StepBar';
import { useTrace } from '../shared/useTrace';
import { useStepper } from '../shared/useStepper';
import { TimingDiagram, type TimingSignal } from '../shared/TimingDiagram';
import type { SimulatorMeta } from '../types';
import { explain } from './explain';

type FfType = 'sr' | 'd' | 'jk' | 't';
type TriggerType = 'posedge' | 'negedge' | 'highlevel' | 'masterslave';

interface InputRow {
  S: string; R: string; D: string; J: string; K: string; T: string;
}

const FF_TYPES: { value: FfType; label: string }[] = [
  { value: 'sr', label: 'SR flip-flop' },
  { value: 'd',  label: 'D flip-flop' },
  { value: 'jk', label: 'JK flip-flop' },
  { value: 't',  label: 'T flip-flop' },
];

const TRIGGER_TYPES: { value: TriggerType; label: string }[] = [
  { value: 'posedge',    label: 'Positive edge-triggered' },
  { value: 'negedge',    label: 'Negative edge-triggered' },
  { value: 'highlevel',  label: 'High-level (latch)' },
  { value: 'masterslave', label: 'Master-slave' },
];

const DEFAULT_INPUTS: InputRow[] = [
  { S: '1', R: '0', D: '1', J: '1', K: '0', T: '1' },
  { S: '0', R: '0', D: '0', J: '1', K: '1', T: '1' },
  { S: '0', R: '1', D: '1', J: '0', K: '1', T: '0' },
  { S: '0', R: '0', D: '1', J: '1', K: '1', T: '1' },
];

function parseBit(value: string): number | null {
  return value === '0' ? 0 : value === '1' ? 1 : null;
}

function buildInputs(ffType: FfType, rows: InputRow[]): Array<Record<string, number>> | null {
  const result: Array<Record<string, number>> = [];
  for (const row of rows) {
    if (ffType === 'sr') {
      const s = parseBit(row.S), r = parseBit(row.R);
      if (s === null || r === null) return null;
      result.push({ S: s, R: r });
    } else if (ffType === 'd') {
      const d = parseBit(row.D);
      if (d === null) return null;
      result.push({ D: d });
    } else if (ffType === 'jk') {
      const j = parseBit(row.J), k = parseBit(row.K);
      if (j === null || k === null) return null;
      result.push({ J: j, K: k });
    } else {
      const t = parseBit(row.T);
      if (t === null) return null;
      result.push({ T: t });
    }
  }
  return result;
}

const TABLE_COLUMNS: Record<FfType, StateColumn[]> = {
  sr: [
    { key: 'S', label: 'S' },
    { key: 'R', label: 'R' },
    { key: 'Q', label: 'Q' },
    { key: 'Q_bar', label: 'Q\u0305' },
    { key: 'action', label: 'Action' },
  ],
  d: [
    { key: 'D', label: 'D' },
    { key: 'Q', label: 'Q' },
    { key: 'Q_bar', label: 'Q\u0305' },
    { key: 'action', label: 'Action' },
  ],
  jk: [
    { key: 'J', label: 'J' },
    { key: 'K', label: 'K' },
    { key: 'Q', label: 'Q' },
    { key: 'Q_bar', label: 'Q\u0305' },
    { key: 'action', label: 'Action' },
  ],
  t: [
    { key: 'T', label: 'T' },
    { key: 'Q', label: 'Q' },
    { key: 'Q_bar', label: 'Q\u0305' },
    { key: 'action', label: 'Action' },
  ],
};

function InputGrid({
  ffType, rows, onChange,
}: {
  ffType: FfType;
  rows: InputRow[];
  onChange: (rows: InputRow[]) => void;
}) {
  function update(i: number, field: keyof InputRow, value: string) {
    if (value !== '0' && value !== '1' && value !== '') return;
    const next = rows.map((r, idx) => idx === i ? { ...r, [field]: value } : r);
    onChange(next);
  }

  function addCycle() {
    onChange([...rows, { S: '0', R: '0', D: '0', J: '0', K: '0', T: '0' }]);
  }

  function removeLast() {
    if (rows.length > 1) onChange(rows.slice(0, -1));
  }

  const signals: (keyof InputRow)[] =
    ffType === 'sr' ? ['S', 'R'] :
    ffType === 'd'  ? ['D'] :
    ffType === 'jk' ? ['J', 'K'] :
    ['T'];

  return (
    <div>
      <table style={{ borderCollapse: 'collapse', fontSize: 15 }} aria-label="Input values per cycle">
        <thead>
          <tr>
            <th scope="col" style={{ padding: '4px 8px', textAlign: 'left' }}>Cycle</th>
            {signals.map((sig) => (
              <th scope="col" key={sig} style={{ padding: '4px 8px', textAlign: 'center', width: 56 }}>{sig}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={i}>
              <td style={{ padding: '4px 8px', fontFamily: 'ui-monospace,Consolas,monospace' }}>{i + 1}</td>
              {signals.map((sig) => (
                <td key={sig} style={{ padding: '4px 8px', textAlign: 'center' }}>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={row[sig]}
                    aria-label={`Cycle ${i + 1} ${sig}`}
                    style={{ width: 40, textAlign: 'center', fontFamily: 'ui-monospace,Consolas,monospace', fontSize: 16 }}
                    onChange={(e) => update(i, sig, e.target.value)}
                  />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
        <button type="button" onClick={addCycle}>Add cycle</button>
        <button type="button" onClick={removeLast} disabled={rows.length <= 1}>Remove last</button>
      </div>
    </div>
  );
}

function FlipFlopSimulator() {
  const [ffType, setFfType] = useState<FfType>('sr');
  const [trigger, setTrigger] = useState<TriggerType>('posedge');
  const [inputRows, setInputRows] = useState<InputRow[]>(DEFAULT_INPUTS);

  const inputs = buildInputs(ffType, inputRows);

  const { trace, error } = useTrace(() => {
    if (inputs === null) throw new Error('Each signal must be 0 or 1.');
    return flipflopTrace(ffType, inputs, trigger);
  }, [ffType, trigger, inputs]);

  const stepper = useStepper(trace?.steps.length ?? 1);

  if (!trace) return <p className="sim-error">{error}</p>;

  const step = trace.steps[stepper.step];
  const s = step.state as Record<string, string | number>;
  const changed = (key: string) => step.changed.includes(key);

  const qVal = String(s.Q);
  const qBarVal = String(s.Q_bar);
  const action = String(s.action);

  const rows: RegisterRow[] = [
    { name: 'Q', bits: qVal === '_' ? '_' : qVal, changed: changed('Q') },
    { name: 'Q\u0305', bits: qBarVal === '_' ? '_' : qBarVal, changed: changed('Q_bar') },
  ];

  // Build timing signals from all steps
  const qSignal: (0 | 1)[] = trace.steps.map((st) => {
    const q = String((st.state as Record<string, string>)['Q']);
    return q === '1' ? 1 : 0;
  });
  const qBarSignal: (0 | 1)[] = trace.steps.map((st) => {
    const qb = String((st.state as Record<string, string>)['Q_bar']);
    return qb === '1' ? 1 : 0;
  });

  const timingSignals: TimingSignal[] = [
    { name: 'Q', values: qSignal },
    { name: 'Q\u0305', values: qBarSignal },
  ];

  function changeType(newType: FfType) {
    setFfType(newType);
    stepper.reset();
  }
  function changeTrigger(newTrigger: TriggerType) {
    setTrigger(newTrigger);
    stepper.reset();
  }
  function changeInputs(rows: InputRow[]) {
    setInputRows(rows);
    stepper.reset();
  }

  return (
    <>
      <h1>Flip-flops, step by step</h1>
      <p>
        Choose a flip-flop type and trigger, then set the input signals for each clock cycle.
        Step through the trace to see how Q and {'Q\u0305'} evolve.
      </p>
      <section>
        <div className="controls" style={{ display: 'flex', flexWrap: 'wrap', gap: '12px 20px', marginBottom: 12 }}>
          <label>
            Flip-flop type
            <select value={ffType} onChange={(e) => changeType(e.target.value as FfType)}>
              {FF_TYPES.map((f) => <option key={f.value} value={f.value}>{f.label}</option>)}
            </select>
          </label>
          <label>
            Trigger
            <select value={trigger} onChange={(e) => changeTrigger(e.target.value as TriggerType)}>
              {TRIGGER_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
            </select>
          </label>
        </div>

        <InputGrid ffType={ffType} rows={inputRows} onChange={changeInputs} />

        {error && <p className="sim-error" role="alert">{error}</p>}

        {/* Large Q and Q-bar display */}
        <div style={{ display: 'flex', gap: 24, margin: '16px 0', alignItems: 'center', flexWrap: 'wrap' }}>
          <div style={{ textAlign: 'center' }}>
            <div style={{ fontSize: 13, color: 'var(--text-muted)', marginBottom: 4 }}>Q</div>
            <div
              style={{
                fontSize: 56,
                fontFamily: 'ui-monospace,Consolas,monospace',
                fontWeight: 700,
                lineHeight: 1,
                padding: '10px 20px',
                border: '2px solid var(--border)',
                borderRadius: 8,
                background: 'var(--surface)',
                minWidth: 80,
                textAlign: 'center',
                color: qVal === '_' ? 'var(--danger-text)' : 'var(--text)',
              }}
              aria-label={`Q is ${qVal === '_' ? 'indeterminate' : qVal}`}
            >
              {qVal}
            </div>
          </div>
          <div style={{ textAlign: 'center' }}>
            <div style={{ fontSize: 13, color: 'var(--text-muted)', marginBottom: 4 }}>{'Q\u0305'}</div>
            <div
              style={{
                fontSize: 56,
                fontFamily: 'ui-monospace,Consolas,monospace',
                fontWeight: 700,
                lineHeight: 1,
                padding: '10px 20px',
                border: '2px solid var(--border)',
                borderRadius: 8,
                background: 'var(--surface)',
                minWidth: 80,
                textAlign: 'center',
                color: qBarVal === '_' ? 'var(--danger-text)' : 'var(--text)',
              }}
              aria-label={`Q-bar is ${qBarVal === '_' ? 'indeterminate' : qBarVal}`}
            >
              {qBarVal}
            </div>
          </div>
          <div style={{ flex: '1 1 180px' }}>
            <span
              style={{
                display: 'inline-block',
                padding: '6px 14px',
                borderRadius: 4,
                fontWeight: 600,
                fontSize: 16,
                color: action === 'invalid' ? 'var(--danger-text)' : 'var(--text)',
                background: action === 'invalid' ? 'var(--danger-bg)' : action === 'toggle' ? 'var(--info-bg)' : 'var(--surface-muted)',
                border: action === 'invalid' ? '1px solid var(--danger-border)' : '1px solid var(--border)',
              }}
            >
              {action}
            </span>
            {action === 'invalid' && (
              <p
                role="alert"
                style={{ marginTop: 8, color: 'var(--danger-text)', fontWeight: 600, maxWidth: '50ch' }}
              >
                Warning: S = 1 and R = 1 simultaneously is the forbidden combination.
                The output Q is indeterminate (shown as {'\u2018_\u2019'}).
              </p>
            )}
          </div>
        </div>

        <RegisterRows rows={rows} caption="Q register at this step" />

        <p className="why">
          <strong>{step.label}</strong>
          {' '}
          {explain[step.explanation_key] ?? ''}
          {step.note ? ` ${step.note}` : ''}
        </p>

        <StepBar stepper={stepper} label={step.label} />

        <TimingDiagram
          signals={timingSignals}
          current={stepper.step}
          onSelect={stepper.setStep}
          clock
          caption="Q and Q-bar over all cycles"
        />

        <StateTable
          steps={trace.steps}
          columns={TABLE_COLUMNS[ffType]}
          current={stepper.step}
          onSelect={stepper.setStep}
          caption="Every step"
        />
      </section>
    </>
  );
}

export const simulator: SimulatorMeta = {
  id: 'flipflop',
  title: 'Flip-Flops',
  unit: 3,
  summary: 'SR, D, JK and T flip-flops with edge-triggered, level-triggered and master-slave behaviour, shown step by step.',
  experiments: [],
  component: FlipFlopSimulator,
};
