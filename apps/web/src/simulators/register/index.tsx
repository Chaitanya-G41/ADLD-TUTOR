import { useMemo, useState } from 'react';
import { registerTrace, type RegisterMode, type ShiftDirection } from '../../../../../packages/engines-ts/register';
import { StepBar } from '../shared/StepBar';
import { TimingDiagram, type TimingSignal } from '../shared/TimingDiagram';
import { useStepper } from '../shared/useStepper';
import type { SimulatorMeta } from '../types';

const MODES: { value: RegisterMode; label: string }[] = [
  { value: 'ring', label: 'Ring counter' },
  { value: 'johnson', label: 'Johnson counter' },
  { value: 'right', label: 'Shift right' },
  { value: 'left', label: 'Shift left' },
  { value: 'hold', label: 'Hold' },
];

const CYCLES = 16;
const BIT_NAMES = ['Q3', 'Q2', 'Q1', 'Q0'];

function defaultStart(mode: RegisterMode, direction: ShiftDirection, previous: string) {
  if (mode === 'johnson') return '0000';
  if (mode === 'ring') return direction === 'right' ? '1000' : '0001';
  return previous;
}

function describe(mode: RegisterMode, direction: ShiftDirection) {
  if (mode === 'hold') return 'Hold: the register keeps its value on every clock edge.';
  const moves = direction === 'right' ? 'Bits move from Q3 toward Q0.' : 'Bits move from Q0 toward Q3.';
  const from = direction === 'right' ? 'Q0' : 'Q3';
  const into = direction === 'right' ? 'Q3' : 'Q0';
  if (mode === 'ring') return `${moves} ${from} feeds back into ${into}, so one bit circulates.`;
  if (mode === 'johnson') return `${moves} The complement of ${from} feeds back into ${into}, which gives 8 states from 4 flip-flops.`;
  return `${moves} A 0 enters at the open end.`;
}

function RegisterSimulator() {
  const [mode, setMode] = useState<RegisterMode>('ring');
  const [direction, setDirection] = useState<ShiftDirection>('right');
  const [start, setStart] = useState('1000');

  const supportsDirection = mode === 'ring' || mode === 'johnson';
  const effectiveDirection: ShiftDirection = mode === 'left' ? 'left' : mode === 'right' ? 'right' : direction;

  const trace = useMemo(
    () => registerTrace(parseInt(start || '0', 2), mode, CYCLES, effectiveDirection),
    [start, mode, effectiveDirection],
  );
  const stepper = useStepper(trace.steps.length, { loop: true });
  const current = trace.steps[stepper.step];
  const bits = String(current.state.Q);

  const signals: TimingSignal[] = BIT_NAMES.map((name, i) => ({
    name,
    values: trace.steps.map((s) => (String(s.state.Q)[i] === '1' ? 1 : 0)),
  }));

  function changeMode(next: RegisterMode) {
    setMode(next);
    setStart(defaultStart(next, direction, start));
    stepper.reset();
  }

  function changeDirection(next: ShiftDirection) {
    setDirection(next);
    setStart(defaultStart(mode, next, start));
    stepper.reset();
  }

  return (
    <>
      <h1>Watch the bits move</h1>
      <p>Step a four-bit register one clock edge at a time. The default follows the trainer kit: bits move from Q3 toward Q0.</p>

      <section>
        <div className="controls">
          <label>
            Mode
            <select value={mode} onChange={(event) => changeMode(event.target.value as RegisterMode)}>
              {MODES.map((m) => (
                <option key={m.value} value={m.value}>
                  {m.label}
                </option>
              ))}
            </select>
          </label>
          {supportsDirection && (
            <label>
              Direction
              <select value={direction} onChange={(event) => changeDirection(event.target.value as ShiftDirection)}>
                <option value="right">Right, Q3 toward Q0</option>
                <option value="left">Left, Q0 toward Q3</option>
              </select>
            </label>
          )}
          <label>
            Starting bits
            <input
              value={start}
              maxLength={4}
              inputMode="numeric"
              onChange={(event) => {
                setStart(event.target.value.replace(/[^01]/g, ''));
                stepper.reset();
              }}
            />
          </label>
        </div>
        <p>{describe(mode, effectiveDirection)}</p>

        <div className="bench">
          <p>
            {current.label}
            {stepper.step === 0 ? ' (starting state)' : ''}
          </p>
          <div className="bits">
            {bits.split('').map((bit, index) => (
              <div key={BIT_NAMES[index]} className={bit === '1' ? 'high' : ''}>
                <small>{BIT_NAMES[index]}</small>
                {bit}
              </div>
            ))}
          </div>
          <p aria-live={stepper.playing ? 'off' : 'polite'}>Register value: {bits}</p>
        </div>

        <StepBar stepper={stepper} label={current.label} />
        <TimingDiagram signals={signals} current={stepper.step} onSelect={stepper.setStep} clock caption="Register outputs" />
      </section>

      <section>
        <h2>Clock history</h2>
        <div className="history">
          {trace.steps.slice(0, stepper.step + 1).map((s) => (
            <button key={s.index} type="button" onClick={() => stepper.setStep(s.index)} aria-current={s.index === stepper.step}>
              {s.index}: {String(s.state.Q)}
            </button>
          ))}
        </div>
      </section>
    </>
  );
}

export const simulator: SimulatorMeta = {
  id: 'register',
  title: 'Shift register and counters',
  unit: 2,
  summary: 'Step a 4-bit register through shift, ring and Johnson modes and watch its timing diagram build.',
  experiments: [6],
  component: RegisterSimulator,
};
