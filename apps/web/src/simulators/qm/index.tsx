import { useState } from 'react';
import { qmTrace } from '../../../../../packages/engines-ts/qm';
import { StateTable, type StateColumn } from '../shared/StateTable';
import { StepBar } from '../shared/StepBar';
import { useTrace } from '../shared/useTrace';
import { useStepper } from '../shared/useStepper';
import type { SimulatorMeta } from '../types';
import { explain } from './explain';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function parseList(text: string): number[] | null {
  const trimmed = text.trim();
  if (trimmed === '') return [];
  const parts = trimmed.split(',');
  const result: number[] = [];
  for (const p of parts) {
    const n = p.trim();
    if (!/^-?\d+$/.test(n)) return null;
    result.push(Number(n));
  }
  return result;
}

/** Show a state value as a compact string. */
function display(value: unknown): string {
  if (value === null || value === undefined) return '\u2013';
  if (Array.isArray(value)) {
    if (value.length === 0) return '\u2205';
    // Array of [term, covered] pairs (PI list)
    if (Array.isArray(value[0])) return (value as [string, number[]][]).map(([t]) => t).join(', ');
    return value.join(', ');
  }
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value);
}

// ---------------------------------------------------------------------------
// Sub-panels rendered at particular explanation-key steps
// ---------------------------------------------------------------------------

interface GroupTableProps {
  groups: Record<string, number[]>;
  variables: number;
}

function GroupTable({ groups, variables }: GroupTableProps) {
  const keys = Object.keys(groups).sort((a, b) => Number(a) - Number(b));
  return (
    <table aria-label="Initial groups by popcount">
      <thead>
        <tr>
          <th scope="col"># of 1s</th>
          <th scope="col">Minterms</th>
          <th scope="col">Binary</th>
        </tr>
      </thead>
      <tbody>
        {keys.map((k) => (
          <tr key={k}>
            <td>{k}</td>
            <td>{groups[k].join(', ')}</td>
            <td style={{ fontFamily: 'ui-monospace, Consolas, monospace' }}>
              {groups[k].map((m) => m.toString(2).padStart(variables, '0')).join(', ')}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

interface PIChartProps {
  primeImplicants: [string, number[]][];
  minterms: number[];
}

function PIChart({ primeImplicants, minterms }: PIChartProps) {
  return (
    <div style={{ overflowX: 'auto', margin: '12px 0' }}>
      <table aria-label="Prime implicant chart">
        <thead>
          <tr>
            <th scope="col">Prime implicant</th>
            {minterms.map((m) => (
              <th scope="col" key={m} style={{ fontFamily: 'ui-monospace, Consolas, monospace', minWidth: 32 }}>
                {m}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {primeImplicants.map(([term, covered]) => (
            <tr key={term}>
              <td style={{ fontFamily: 'ui-monospace, Consolas, monospace' }}>{term}</td>
              {minterms.map((m) => (
                <td key={m} style={{ textAlign: 'center' }}>
                  {covered.includes(m) ? '\u00d7' : ''}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Step-detail panel: shows a visual relevant to the current step type
// ---------------------------------------------------------------------------

interface StepDetailProps {
  explanationKey: string;
  state: Record<string, unknown>;
  variables: number;
}

function StepDetail({ explanationKey, state, variables }: StepDetailProps) {
  if (explanationKey === 'qm.setup') {
    const groups = state['groups'] as Record<string, number[]>;
    return <GroupTable groups={groups} variables={variables} />;
  }
  if (explanationKey === 'qm.chart') {
    const pis = state['prime_implicants'] as [string, number[]][];
    const minterms = state['minterms'] as number[];
    return <PIChart primeImplicants={pis} minterms={minterms} />;
  }
  if (explanationKey === 'qm.combine') {
    const a = state['term_a'] as string;
    const b = state['term_b'] as string;
    const r = state['result'] as string;
    return (
      <div style={{ fontFamily: 'ui-monospace, Consolas, monospace', fontSize: 18, margin: '12px 0' }} role="img" aria-label={`Combine ${a} and ${b} to get ${r}`}>
        {a} + {b} &rarr; <strong>{r}</strong>
      </div>
    );
  }
  if (explanationKey === 'qm.prime') {
    const term = state['term'] as string;
    const covered = state['minterms_covered'] as number[];
    return (
      <div style={{ margin: '12px 0' }}>
        <span style={{ fontFamily: 'ui-monospace, Consolas, monospace', fontSize: 18 }}>{term}</span>
        {' '}covers minterms {covered.join(', ')}
      </div>
    );
  }
  if (explanationKey === 'qm.essential') {
    const term = state['term'] as string;
    const em = state['essential_minterm'] as number;
    return (
      <div style={{ margin: '12px 0' }}>
        <span style={{ fontFamily: 'ui-monospace, Consolas, monospace', fontSize: 18 }}>{term}</span>
        {' '}is the only prime implicant for minterm <strong>{em}</strong>.
      </div>
    );
  }
  if (explanationKey === 'qm.cover') {
    const cover = state['cover'] as [string, number[]][];
    const uncovered = state['uncovered'] as number[];
    return (
      <div style={{ margin: '12px 0' }}>
        <strong>Cover:</strong>{' '}
        {cover.map(([t]) => t).join(', ') || '\u2205'}
        {uncovered.length > 0 && (
          <span style={{ color: 'var(--danger-text)' }}>{' '}(uncovered: {uncovered.join(', ')})</span>
        )}
      </div>
    );
  }
  if (explanationKey === 'qm.result') {
    const expr = state['expression'] as string;
    return (
      <p className="sim-result" role="status">
        Minimal SOP: <code>{expr}</code>
      </p>
    );
  }
  return null;
}

// ---------------------------------------------------------------------------
// State table columns – chosen to be meaningful for every step type
// ---------------------------------------------------------------------------

const COLUMNS: StateColumn[] = [
  { key: 'term_a', label: 'Term A' },
  { key: 'term_b', label: 'Term B' },
  { key: 'result', label: 'Result' },
  { key: 'term', label: 'Term' },
  { key: 'expression', label: 'Expression' },
];

// ---------------------------------------------------------------------------
// Main component
// ---------------------------------------------------------------------------

function QmSimulator() {
  const [variables, setVariables] = useState(4);
  const [mintermText, setMintermText] = useState('0,1,2,5,8,9,10');
  const [dontcareText, setDontcareText] = useState('');

  const minterms = parseList(mintermText);
  const dontcares = parseList(dontcareText);

  const { trace, error } = useTrace(() => {
    if (minterms === null) throw new Error('Minterms must be a comma-separated list of whole numbers, e.g. 0,1,3,5');
    if (dontcares === null) throw new Error("Don't-cares must be a comma-separated list of whole numbers, or leave blank");
    if (minterms.length === 0) throw new Error('Enter at least one minterm.');
    return qmTrace(minterms, dontcares, variables);
  }, [minterms?.join(','), dontcares?.join(','), variables]);

  const stepper = useStepper(trace?.steps.length ?? 1);
  const step = trace?.steps[stepper.step];

  function change(setter: (v: string) => void, value: string) {
    setter(value);
    stepper.reset();
  }

  const finalStep = trace?.steps[trace.steps.length - 1];
  const expression = finalStep?.state['expression'] as string | undefined;

  return (
    <>
      <h1>Quine-McCluskey, step by step</h1>
      <p>Enter minterms and optional {'don\u2019t-cares'}, then step through grouping, combining, prime implicant selection and minimal cover.</p>
      <section>
        <div className="controls">
          <label>
            Variables
            <select
              value={variables}
              onChange={(e) => { setVariables(Number(e.target.value)); stepper.reset(); }}
            >
              {[2, 3, 4, 5, 6].map((v) => (
                <option key={v} value={v}>{v} ({String.fromCharCode(64 + v)} to A)</option>
              ))}
            </select>
          </label>
          <label>
            Minterms (comma-separated)
            <input
              value={mintermText}
              inputMode="numeric"
              spellCheck={false}
              aria-label="Minterms as comma-separated integers"
              onChange={(e) => change(setMintermText, e.target.value)}
            />
          </label>
          <label>
            Don&apos;t-cares (comma-separated, or blank)
            <input
              value={dontcareText}
              inputMode="numeric"
              spellCheck={false}
              aria-label="Don't-cares as comma-separated integers, or leave blank"
              onChange={(e) => change(setDontcareText, e.target.value)}
            />
          </label>
        </div>

        {error && <p className="sim-error" role="alert">{error}</p>}

        {trace && step && (
          <>
            <p className="why">
              <strong>{step.label}</strong>
              {explain[step.explanation_key]}
              {step.note ? ` ${step.note}` : ''}
            </p>

            <StepDetail
              explanationKey={step.explanation_key}
              state={step.state as Record<string, unknown>}
              variables={variables}
            />

            {expression && step.explanation_key !== 'qm.result' && (
              <p className="sim-result" role="status">
                Minimal SOP: <code>{expression}</code>
              </p>
            )}

            <StepBar stepper={stepper} label={step.label} />

            <StateTable
              steps={trace.steps}
              columns={COLUMNS}
              current={stepper.step}
              onSelect={stepper.setStep}
              caption="Every step"
            />
          </>
        )}
      </section>
    </>
  );
}

export const simulator: SimulatorMeta = {
  id: 'qm',
  title: 'Quine-McCluskey',
  unit: 2,
  summary: 'Tabulate prime implicants and find the minimal SOP expression step by step.',
  experiments: [2],
  component: QmSimulator,
};
