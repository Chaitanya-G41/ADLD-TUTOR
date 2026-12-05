import { useEffect, useMemo, useState } from 'react';
import {
  registerTrace,
  RegisterMode,
  ShiftDirection,
} from '../../../packages/engines-ts/register';

const MODES: RegisterMode[] = ['ring', 'johnson', 'left', 'right', 'hold'];

export function Simulator() {
  const [mode, setMode] = useState<RegisterMode>('ring');
  const [direction, setDirection] = useState<ShiftDirection>('right');
  const [start, setStart] = useState('1000');
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(700);

  const supportsDirection = mode === 'ring' || mode === 'johnson';
  const effectiveDirection: ShiftDirection =
    mode === 'left' ? 'left' : mode === 'right' ? 'right' : direction;

  const states = useMemo(
    () =>
      registerTrace(parseInt(start || '0', 2), mode, 16, effectiveDirection)
        .steps,
    [start, mode, effectiveDirection],
  );

  useEffect(() => {
    if (!playing) return;
    const timer = setInterval(
      () => setStep((s) => (s < 16 ? s + 1 : 0)),
      speed,
    );
    return () => clearInterval(timer);
  }, [playing, speed]);

  const current = states[step]?.state.Q ?? '0000';
  const directionLabel =
    mode === 'hold'
      ? 'HOLD'
      : effectiveDirection === 'right'
        ? 'Q3 → Q0 (shift right)'
        : 'Q0 → Q3 (shift left)';

  function handleModeChange(nextMode: RegisterMode) {
    setMode(nextMode);
    if (nextMode === 'johnson') {
      setStart('0000');
    } else if (nextMode === 'ring') {
      setStart(direction === 'right' ? '1000' : '0001');
    }
    setStep(0);
  }

  return (
    <>
      <p className="eyebrow">VIRTUAL BENCH / UNIT II</p>
      <h1>Watch the bits move.</h1>
      <p>
        Trainer-kit default: Q0 feeds Q3 and the register shifts right (configurable).
      </p>

      <section>
        <div className="controls">
          <label>
            Register mode
            <select
              value={mode}
              onChange={(e) => handleModeChange(e.target.value as RegisterMode)}
            >
              {MODES.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </label>

          {supportsDirection && (
            <label>
              Shift direction
              <select
                value={direction}
                onChange={(e) => {
                  const next = e.target.value as ShiftDirection;
                  setDirection(next);
                  if (mode === 'ring') {
                    setStart(next === 'right' ? '1000' : '0001');
                  }
                  setStep(0);
                }}
              >
                <option value="right">Right (Q0 → Q3)</option>
                <option value="left">Left (Q3 → Q0)</option>
              </select>
            </label>
          )}

          <label>
            Initial bits
            <input
              value={start}
              maxLength={4}
              onChange={(e) => {
                setStart(e.target.value.replace(/[^01]/g, ''));
                setStep(0);
              }}
            />
          </label>

          <label>
            Clock interval
            <select
              value={speed}
              onChange={(e) => setSpeed(Number(e.target.value))}
            >
              <option value={1200}>Slow</option>
              <option value={700}>Normal</option>
              <option value={250}>Fast</option>
            </select>
          </label>
        </div>

        <div className="bench">
          <p>
            CLOCK EDGE {step} · {directionLabel}
          </p>
          <div className="bits">
            {current.split('').map((bit, index) => (
              <div key={index} className={bit === '1' ? 'high' : ''}>
                <small>Q{3 - index}</small>
                {bit}
              </div>
            ))}
          </div>
          <p aria-live="polite">Register state: {current}</p>
        </div>

        <div className="controls">
          <button disabled={!step} onClick={() => setStep(step - 1)}>
            Previous
          </button>
          <button onClick={() => setPlaying(!playing)}>
            {playing ? 'Pause' : 'Play'}
          </button>
          <button disabled={step === 16} onClick={() => setStep(step + 1)}>
            Next edge
          </button>
          <button
            onClick={() => {
              setPlaying(false);
              setStep(0);
            }}
          >
            Reset
          </button>
          <input
            aria-label="Clock step"
            type="range"
            min="0"
            max="16"
            value={step}
            onChange={(e) => setStep(Number(e.target.value))}
          />
        </div>
      </section>

      <section>
        <h2>Clock history</h2>
        <div className="history">
          {states.slice(0, step + 1).map((s) => (
            <button key={s.index} onClick={() => setStep(s.index)}>
              {s.index}: {s.state.Q}
            </button>
          ))}
        </div>
      </section>
    </>
  );
}
