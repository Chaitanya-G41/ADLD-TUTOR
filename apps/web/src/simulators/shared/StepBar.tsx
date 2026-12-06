import type { KeyboardEvent } from 'react';
import { SPEEDS, type Stepper } from './useStepper';
import './shared.css';

interface StepBarProps {
  stepper: Stepper;
  /** Name of the current step, read out by screen readers (for example "Clock 3"). */
  label?: string;
}

/** The one set of step controls every simulator uses: back, play, forward, reset, scrubber, speed. */
export function StepBar({ stepper, label }: StepBarProps) {
  const { step, last, total, playing, atStart, atEnd } = stepper;

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if ((event.target as HTMLElement).tagName !== 'BUTTON') return;
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      stepper.prev();
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      stepper.next();
    }
  }

  return (
    <div className="stepbar" role="group" aria-label="Step controls" onKeyDown={onKeyDown}>
      <button type="button" onClick={stepper.prev} disabled={atStart}>
        Back
      </button>
      <button type="button" onClick={stepper.toggle} disabled={total <= 1}>
        {playing ? 'Pause' : 'Play'}
      </button>
      <button type="button" onClick={stepper.next} disabled={atEnd}>
        Forward
      </button>
      <button type="button" className="quiet" onClick={stepper.reset}>
        Reset
      </button>
      <input
        className="stepbar-scrub"
        type="range"
        min={0}
        max={last}
        value={step}
        aria-label="Step"
        aria-valuetext={`Step ${step + 1} of ${total}${label ? `: ${label}` : ''}`}
        onChange={(event) => stepper.setStep(Number(event.target.value))}
      />
      <span className="stepbar-count" aria-live={playing ? 'off' : 'polite'}>
        Step {step + 1} of {total}
      </span>
      <label className="stepbar-speed">
        Speed
        <select value={stepper.speed} onChange={(event) => stepper.setSpeed(Number(event.target.value))}>
          {SPEEDS.map((s) => (
            <option key={s.ms} value={s.ms}>
              {s.label}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}
