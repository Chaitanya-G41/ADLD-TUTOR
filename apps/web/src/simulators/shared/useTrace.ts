import { useMemo, useRef } from 'react';
import type { StepTrace } from '../../../../../packages/engines-ts/trace';

/**
 * Builds a trace from the learner's inputs. If the inputs are not valid (for example a number out of
 * range while typing) the engine's message is returned as `error` and the last good trace stays on screen.
 */
export function useTrace(build: () => StepTrace, deps: ReadonlyArray<unknown>): { trace: StepTrace | null; error: string | null } {
  const last = useRef<StepTrace | null>(null);
  const result = useMemo(() => {
    try {
      return { trace: build(), error: null as string | null };
    } catch (problem) {
      return { trace: null, error: problem instanceof Error ? problem.message : String(problem) };
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  if (result.trace) last.current = result.trace;
  return { trace: result.trace ?? last.current, error: result.error };
}

/** Whole-number text from a field, or null while it is empty or not a number. */
export function parseWhole(text: string): number | null {
  return /^-?\d+$/.test(text.trim()) ? Number(text.trim()) : null;
}
