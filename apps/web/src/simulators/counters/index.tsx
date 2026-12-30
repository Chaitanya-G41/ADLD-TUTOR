import { useState } from 'react';
import { countersTrace } from '../../../../../packages/engines-ts/counters';
import { RegisterRows, type RegisterRow } from '../shared/RegisterRows';
import { StateTable, type StateColumn } from '../shared/StateTable';
import { StepBar } from '../shared/StepBar';
import { TimingDiagram, type TimingSignal } from '../shared/TimingDiagram';
import { useTrace } from '../shared/useTrace';
import { useStepper } from '../shared/useStepper';
import type { SimulatorMeta } from '../types';
import { explain } from './explain';

const COUNTER_TYPES = [
  { value: 'ripple', label: 'Ripple (asynchronous)' },
  { value: 'sync', label: 'Synchronous' },
  { value: 'mod', label: 'Mod-N' },
  { value: 'selfc', label: 'Self-correcting' },
  { value: 'ic74192', label: '74192 BCD up/down' },
] as const;

const BIT_NAMES = ['Q3', 'Q2', 'Q1', 'Q0'];

const TABLE_COLUMNS: StateColumn[] = [
  { key: 'count', label: 'Count' },
  { key: 'Q', label: 'Q (binary)' },
  { key: 'carry_out', label: 'Carry' },
];

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, Math.round(value)));
}

function parsePositiveInt(text: string, min: number, max: number, fallback: number): number {
  const n = parseInt(text, 10);
  return Number.isFinite(n) ? clamp(n, min, max) : fallback;
}

function CountersSimulator() {
  const [counterType, setCounterType] = useState('sync');
  const [modText, setModText] = useState('16');
  const [cyclesText, setCyclesText] = useState('16');
  const [direction, setDirection] = useState('up');
  const [initialText, setInitialText] = useState('0');

  const mod = parsePositiveInt(modText, 2, 16, 16);
  const cycles = parsePositiveInt(cyclesText, 4, 32, 16);
  const initial = parsePositiveInt(initialText, 0, 15, 0);

  const { trace, error } = useTrace(
    () => countersTrace(counterType, mod, cycles, direction, initial),
    [counterType, mod, cycles, direction, initial],
  );

  const stepper = useStepper(trace?.steps.length ?? 1);
  if (!trace) return <p className="sim-error">{error}</p>;

  const step = trace.steps[stepper.step];
  const s = step.state as {
    Q: string;
    count: number;
    carry_out: string;
    borrow_out: string;
    invalid_state: boolean;
    propagation: number[];
  };

  const changed = (key: string) => step.changed.includes(key);

  const registerRows: RegisterRow[] = [
    { name: 'Q', bits: s.Q, changed: changed('Q') },
  ];

  const signals: TimingSignal[] = BIT_NAMES.map((name, i) => ({
    name,
    values: trace.steps.map((st) => ((st.state as { Q: string }).Q[i] === '1' ? 1 : 0)),
  }));

  function reset() {
    stepper.reset();
  }

  const is74192 = counterType === 'ic74192';
  const isSelfC = counterType === 'selfc';

  const selfc5Note =
    isSelfC && mod === 5
      ? 'The sequence 4\u21926\u21927\u21923\u21921\u21924 is from RVCE Lab Exp 7.'
      : null;

  return (
    <>
      <h1>Counters, step by step</h1>
      <p>
        Step through ripple, synchronous, Mod-N, self-correcting and 74192 BCD counters. Change a
        setting and the trace rebuilds.
      </p>

      <section>
        <div className="controls">
          <label>
            Counter type
            <select
              value={counterType}
              onChange={(e) => {
                const next = e.target.value;
                setCounterType(next);
                // ic74192 is BCD only
                if (next === 'ic74192') setModText('10');
                // selfc mod=5 gives the RVCE 4-6-7-3-1 sequence
                if (next === 'selfc' && mod === 5) setInitialText('4');
                reset();
              }}
            >
              {COUNTER_TYPES.map((ct) => (
                <option key={ct.value} value={ct.value}>
                  {ct.label}
                </option>
              ))}
            </select>
          </label>

          <label>
            Modulus (2–16)
            <input
              value={modText}
              inputMode="numeric"
              disabled={is74192}
              onChange={(e) => {
                setModText(e.target.value);
                reset();
              }}
            />
          </label>

          <label>
            Cycles (4–32)
            <input
              value={cyclesText}
              inputMode="numeric"
              onChange={(e) => {
                setCyclesText(e.target.value);
                reset();
              }}
            />
          </label>

          <label>
            Direction
            <select
              value={direction}
              onChange={(e) => {
                setDirection(e.target.value);
                reset();
              }}
            >
              <option value="up">Up</option>
              <option value="down">Down</option>
            </select>
          </label>

          <label>
            Initial value (0–15)
            <input
              value={initialText}
              inputMode="numeric"
              onChange={(e) => {
                setInitialText(e.target.value);
                reset();
              }}
            />
          </label>
        </div>

        {error && (
          <p className="sim-error" role="alert">
            {error}
          </p>
        )}

        {selfc5Note && <p className="why">{selfc5Note}</p>}

        <p className="why">
          <strong>{step.label}</strong>
          {' \u2014 '}
          {explain[step.explanation_key] ?? step.explanation_key}
          {step.note ? ` ${step.note}` : ''}
        </p>

        <RegisterRows rows={registerRows} caption="Q register at this step" />

        <p className="sim-result" role="status">
          Count: <strong>{s.count}</strong> (binary: <code>{s.Q}</code>)
        </p>

        {s.carry_out === '1' && (
          <p role="status">
            <strong>Carry out</strong> — counter wrapped around.
          </p>
        )}
        {is74192 && s.borrow_out === '1' && (
          <p role="status">
            <strong>Borrow</strong> — counter wrapped below zero.
          </p>
        )}
        {isSelfC && s.invalid_state && (
          <p role="alert" className="sim-error">
            <strong>Invalid state</strong> — this state is outside the valid sequence and will be
            corrected on the next clock (lock-out behaviour).
          </p>
        )}
        {isSelfC && mod === 5 && (
          <div style={{ marginTop: '0.75rem', padding: '10px', borderRadius: 4, background: 'var(--success-bg)', border: '1px solid var(--success-border)' }}>
            <strong style={{ fontSize: '0.85rem' }}>RVCE Exp 7 lock-out sequence (mod 5):</strong>
            <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginTop: '6px' }}>
              {[4, 6, 7, 3, 1].map((v) => (
                <span key={v} style={{ padding: '2px 8px', borderRadius: 4, background: 'var(--surface)', color: 'var(--text)', border: '1px solid var(--success-border)', fontFamily: 'monospace', fontSize: '0.85rem' }}>
                  {v}
                </span>
              ))}
              <span style={{ padding: '2px 8px', borderRadius: 4, background: 'var(--danger-bg)', color: 'var(--danger-text)', border: '1px solid var(--danger-border)', fontFamily: 'monospace', fontSize: '0.85rem' }}>
                any other → lock out to 4
              </span>
            </div>
            <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '6px' }}>
              States outside [4, 6, 7, 3, 1] are detected as invalid and forced back to 4 on the
              next clock edge (self-correcting / lock-out behaviour).
            </p>
          </div>
        )}
        {isSelfC && mod !== 5 && (
          <div style={{ marginTop: '0.75rem', padding: '10px', borderRadius: 4, background: 'var(--success-bg)', border: '1px solid var(--success-border)' }}>
            <strong style={{ fontSize: '0.85rem' }}>Lock-out behaviour:</strong>
            <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '4px' }}>
              Any state ≥ Mod-{mod} is invalid and locks out to 0 on the next clock edge.
            </p>
          </div>
        )}

        {counterType === 'ripple' && s.propagation.length > 0 && (
          <p role="status">
            Bits that toggled this clock (0=MSB, 3=LSB):{' '}
            {s.propagation.map((p) => `Q${3 - p}`).join(', ')}. In a real ripple counter these
            change in series, not simultaneously.
          </p>
        )}

        <StepBar stepper={stepper} label={step.label} />

        <TimingDiagram
          signals={signals}
          current={stepper.step}
          onSelect={stepper.setStep}
          clock
          caption="Counter output Q over all cycles"
        />

        <StateTable
          steps={trace.steps}
          columns={TABLE_COLUMNS}
          current={stepper.step}
          onSelect={stepper.setStep}
          caption="All steps"
        />
      </section>
    </>
  );
}

export const simulator: SimulatorMeta = {
  id: 'counters',
  title: 'Counters',
  unit: 3,
  summary:
    'Step through ripple, synchronous, Mod-N, self-correcting and 74192 BCD counters with a timing diagram and state table.',
  experiments: [6, 7],
  component: CountersSimulator,
};
