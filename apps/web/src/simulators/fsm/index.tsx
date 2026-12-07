import { useState } from 'react';
import { fsmImplication, fsmTrace } from '../../../../../packages/engines-ts/fsm';
import { StateTable, type StateColumn } from '../shared/StateTable';
import { StepBar } from '../shared/StepBar';
import { useStepper } from '../shared/useStepper';
import { useTrace } from '../shared/useTrace';
import type { SimulatorMeta } from '../types';
import { explain } from './explain';

type Mode = 'moore_1011' | 'mealy_101' | 'reduce';

const MOORE_1011 = {
  states: ['S0', 'S1', 'S2', 'S3', 'S4'],
  transitions: {
    S0: { '0': 'S0', '1': 'S1' },
    S1: { '0': 'S2', '1': 'S1' },
    S2: { '0': 'S0', '1': 'S3' },
    S3: { '0': 'S2', '1': 'S4' },
    S4: { '0': 'S2', '1': 'S1' },
  },
  initialState: 'S0',
  outputMap: { S0: '0', S1: '0', S2: '0', S3: '0', S4: '1' },
};

const MEALY_101 = {
  states: ['A', 'B', 'C'],
  transitions: {
    A: { '0': 'A', '1': 'B' },
    B: { '0': 'C', '1': 'B' },
    C: { '0': 'A', '1': 'B' },
  },
  initialState: 'A',
  outputMap: {
    A: { '0': '0', '1': '0' },
    B: { '0': '0', '1': '0' },
    C: { '0': '0', '1': '1' },
  },
};

const REDUCE_DEMO = {
  states: ['A', 'B', 'C', 'D'],
  transitions: {
    A: { '0': 'B', '1': 'C' },
    B: { '0': 'D', '1': 'C' },
    C: { '0': 'B', '1': 'A' },
    D: { '0': 'B', '1': 'C' },
  },
  outputMap: { A: '0', B: '0', C: '1', D: '0' },
};

function parseBits(text: string): number[] {
  const cleaned = text.replace(/\s+/g, '');
  if (!/^[01]+$/.test(cleaned)) {
    throw new Error('Enter a binary input sequence of 0s and 1s (e.g. 101101).');
  }
  return cleaned.split('').map(Number);
}

const TRACE_COLS: StateColumn[] = [
  { key: 'state', label: 'State' },
  { key: 'input', label: 'In' },
  { key: 'output', label: 'Out' },
  { key: 'output_sequence', label: 'Output seq' },
];

const REDUCE_COLS: StateColumn[] = [
  { key: 'equivalent_pairs', label: 'Equivalent pairs' },
  { key: 'reduced_states', label: 'Reduced states' },
];

function FsmSimulator() {
  const [mode, setMode] = useState<Mode>('moore_1011');
  const [seqText, setSeqText] = useState('1011011');

  const { trace, error } = useTrace(() => {
    if (mode === 'moore_1011') {
      return fsmTrace(
        'moore',
        MOORE_1011.states,
        MOORE_1011.transitions,
        MOORE_1011.initialState,
        parseBits(seqText),
        MOORE_1011.outputMap,
      );
    }
    if (mode === 'mealy_101') {
      return fsmTrace(
        'mealy',
        MEALY_101.states,
        MEALY_101.transitions,
        MEALY_101.initialState,
        parseBits(seqText),
        MEALY_101.outputMap,
      );
    }
    return fsmImplication('moore', REDUCE_DEMO.states, REDUCE_DEMO.transitions, REDUCE_DEMO.outputMap);
  }, [mode, seqText]);

  const stepper = useStepper(trace?.steps.length ?? 0);
  const step = trace?.steps[stepper.step] ?? trace?.steps[0];
  const st = (step?.state ?? {}) as Record<string, unknown>;

  return (
    <>
      <h1>Finite state machines (Mealy, Moore &amp; reduction)</h1>
      <p>Step through Mealy and Moore sequence detectors and state-table reduction using an implication table.</p>

      <section>
        <div className="controls">
          <label>
            Mode
            <select value={mode} onChange={(e) => { setMode(e.target.value as Mode); stepper.reset(); }}>
              <option value="moore_1011">Moore 1011 sequence detector</option>
              <option value="mealy_101">Mealy 101 sequence detector</option>
              <option value="reduce">Implication-table state reduction</option>
            </select>
          </label>
          {mode !== 'reduce' && (
            <label>
              Input sequence (0/1)
              <input value={seqText} onChange={(e) => { setSeqText(e.target.value); stepper.reset(); }} />
            </label>
          )}
        </div>

        {error && <p className="sim-error" role="alert">{error}</p>}

        {trace && step && (
          <>
            <div className="why" aria-live="polite">
              <strong>{step.label}</strong>
              <p>{explain[step.explanation_key] ?? ''}</p>
              {mode !== 'reduce' && (
                <p className="sim-result">
                  Current state: <code>{String(st.state ?? '')}</code> · Output sequence:{' '}
                  <code>{String(st.output_sequence ?? '') || '∅'}</code>
                </p>
              )}
              {mode === 'reduce' && Array.isArray(st.reduced_states) && (
                <p className="sim-result">
                  Reduced states: <code>{(st.reduced_states as string[]).join(', ')}</code>
                </p>
              )}
            </div>

            <StepBar stepper={stepper} label={step.label} />

            <StateTable
              caption={mode === 'reduce' ? 'Implication table steps' : 'FSM transitions'}
              steps={trace.steps}
              columns={mode === 'reduce' ? REDUCE_COLS : TRACE_COLS}
              current={stepper.step}
              onSelect={stepper.setStep}
            />
          </>
        )}
      </section>
    </>
  );
}

export const simulator: SimulatorMeta = {
  id: 'fsm',
  title: 'Mealy / Moore FSM & reduction',
  unit: 3,
  summary: 'Sequence detectors (Mealy vs Moore timing) and implication-table state reduction.',
  experiments: [],
  component: FsmSimulator,
};
