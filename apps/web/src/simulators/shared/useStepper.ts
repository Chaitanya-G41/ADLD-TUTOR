import { useCallback, useEffect, useState } from 'react';

export const SPEEDS = [
  { label: 'Slow', ms: 1200 },
  { label: 'Normal', ms: 700 },
  { label: 'Fast', ms: 250 },
] as const;

export interface StepperOptions {
  /** Start again from step 0 after the last step while playing. Default false. */
  loop?: boolean;
  initialSpeed?: number;
}

/**
 * Step position, play/pause and speed for any trace.
 * `total` is the number of steps (trace.steps.length). Step 0 is the starting state.
 */
export function useStepper(total: number, { loop = false, initialSpeed = 700 }: StepperOptions = {}) {
  const last = Math.max(0, total - 1);
  const [step, setRawStep] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(initialSpeed);

  const setStep = useCallback((n: number) => setRawStep(Math.min(last, Math.max(0, Math.round(n)))), [last]);

  // Keep the position valid when the trace gets shorter (for example after changing inputs).
  useEffect(() => {
    setRawStep((s) => Math.min(s, last));
  }, [last]);

  useEffect(() => {
    if (!playing) return;
    if (step >= last && !loop) {
      setPlaying(false);
      return;
    }
    const timer = window.setTimeout(() => setRawStep((s) => (s >= last ? 0 : s + 1)), speed);
    return () => window.clearTimeout(timer);
  }, [playing, step, speed, last, loop]);

  return {
    step,
    last,
    total,
    playing,
    speed,
    atStart: step <= 0,
    atEnd: step >= last,
    setStep,
    setSpeed,
    next: () => setStep(step + 1),
    prev: () => setStep(step - 1),
    toggle: () => {
      // Pressing Play on the last step starts again from the beginning.
      if (!playing && step >= last && last > 0) setRawStep(0);
      setPlaying((p) => !p);
    },
    reset: () => {
      setPlaying(false);
      setRawStep(0);
    },
  };
}

export type Stepper = ReturnType<typeof useStepper>;
