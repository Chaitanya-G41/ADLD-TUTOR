import { useMemo, useState } from 'react';
import { registerTrace, type RegisterMode, type ShiftDirection, type UniversalOp } from '../../../../../packages/engines-ts/register';
import { StepBar } from '../shared/StepBar';
import { TimingDiagram, type TimingSignal } from '../shared/TimingDiagram';
import { useStepper } from '../shared/useStepper';
import type { SimulatorMeta } from '../types';

const MODES: { value: RegisterMode; label: string }[] = [
  { value: 'ring', label: 'Ring counter' },
  { value: 'johnson', label: 'Johnson counter' },
  { value: 'siso', label: 'SISO (Serial-In Serial-Out)' },
  { value: 'sipo', label: 'SIPO (Serial-In Parallel-Out)' },
  { value: 'piso', label: 'PISO (Parallel-In Serial-Out)' },
  { value: 'pipo', label: 'PIPO (Parallel-In Parallel-Out)' },
  { value: 'universal', label: 'Universal 4-bit (Hold/Left/Right/Load)' },
  { value: 'right', label: 'Shift right (0-fill)' },
  { value: 'left', label: 'Shift left (0-fill)' },
  { value: 'hold', label: 'Hold' },
];

const CYCLES = 8;
const BIT_NAMES = ['Q3', 'Q2', 'Q1', 'Q0'];

function defaultStart(mode: RegisterMode, direction: ShiftDirection, previous: string) {
  if (mode === 'johnson' || mode === 'siso' || mode === 'sipo') return '0000';
  if (mode === 'piso' || mode === 'pipo' || mode === 'universal') return '1011';
  if (mode === 'ring') return direction === 'right' ? '1000' : '0001';
  return previous;
}

function describe(mode: RegisterMode, direction: ShiftDirection) {
  if (mode === 'hold') return 'Hold: the register keeps its value on every clock edge.';
  if (mode === 'siso') return 'SISO: data enters serially 1 bit per clock and exits from the opposite end.';
  if (mode === 'sipo') return 'SIPO: data enters serially 1 bit per clock and all 4 bits Q3..Q0 are read in parallel.';
  if (mode === 'piso') return 'PISO: all 4 bits are loaded in parallel, then shifted out serially one bit per clock.';
  if (mode === 'pipo') return 'PIPO: all 4 input bits are latched simultaneously onto Q3..Q0 on the clock edge.';
  if (mode === 'universal') return 'Universal 4-bit shift register: select Hold (00), Shift Right (01), Shift Left (10), or Parallel Load (11) per clock.';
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
  const [serialSeq, setSerialSeq] = useState('1011');
  const [univOp, setUnivOp] = useState<'hold' | 'right' | 'left' | 'load'>('right');

  const supportsDirection = mode === 'ring' || mode === 'johnson' || mode === 'siso' || mode === 'sipo' || mode === 'piso';
  const effectiveDirection: ShiftDirection = mode === 'left' ? 'left' : mode === 'right' ? 'right' : direction;

  const trace = useMemo(() => {
    const val = parseInt(start.padEnd(4, '0').slice(0, 4) || '0', 2);
    if (mode === 'universal') {
      const ops: UniversalOp[] =
        univOp === 'load'
          ? [{ op: 'load', data: val }, { op: 'hold' }, { op: 'right', serial_in: 1 }, { op: 'left', serial_in: 0 }]
          : Array.from({ length: CYCLES }, (_, i) => ({
              op: univOp,
              serial_in: Number(serialSeq[i % Math.max(1, serialSeq.length)] ?? '0'),
              data: val,
            }));
      return registerTrace(val, 'universal', ops.length, effectiveDirection, 0, ops);
    }
    return registerTrace(val, mode, CYCLES, effectiveDirection, serialSeq || '0');
  }, [start, mode, effectiveDirection, serialSeq, univOp]);

  const stepper = useStepper(trace.steps.length, { loop: true });
  const current = trace.steps[stepper.step] ?? trace.steps[0];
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
      <p>Step a four-bit register one clock edge at a time: ring, Johnson, SISO, SIPO, PISO, PIPO, and universal modes.</p>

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
          {mode === 'universal' && (
            <label>
              Control (S1 S0)
              <select value={univOp} onChange={(e) => { setUnivOp(e.target.value as 'hold' | 'right' | 'left' | 'load'); stepper.reset(); }}>
                <option value="hold">00 — Hold</option>
                <option value="right">01 — Shift right</option>
                <option value="left">10 — Shift left</option>
                <option value="load">11 — Parallel load demo</option>
              </select>
            </label>
          )}
          <label>
            Starting / parallel bits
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
          {(mode === 'siso' || mode === 'sipo' || mode === 'universal') && (
            <label>
              Serial input sequence
              <input
                value={serialSeq}
                maxLength={8}
                inputMode="numeric"
                onChange={(event) => {
                  setSerialSeq(event.target.value.replace(/[^01]/g, ''));
                  stepper.reset();
                }}
              />
            </label>
          )}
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
          <p aria-live={stepper.playing ? 'off' : 'polite'}>
            Register value: {bits}
            {current.state.serial_out !== undefined ? ` · Serial out: ${String(current.state.serial_out)}` : ''}
            {current.state.S1S0 !== undefined ? ` · S1S0: ${String(current.state.S1S0)}` : ''}
          </p>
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
  summary: 'Step a 4-bit register through SISO, SIPO, PISO, PIPO, universal, ring, and Johnson modes.',
  experiments: [6],
  component: RegisterSimulator,
};
