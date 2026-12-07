import { useState } from 'react';
import { kmapTrace, type KmapForm } from '../../../../../packages/engines-ts/kmap';
import { StateTable, type StateColumn } from '../shared/StateTable';
import { StepBar } from '../shared/StepBar';
import { useStepper } from '../shared/useStepper';
import { useTrace } from '../shared/useTrace';
import type { SimulatorMeta } from '../types';
import { explain } from './explain';

function parseList(text: string): number[] | null {
  const trimmed = text.trim();
  if (trimmed === '') return [];
  const out: number[] = [];
  for (const part of trimmed.split(',')) {
    const t = part.trim();
    if (!/^-?\d+$/.test(t)) return null;
    out.push(Number(t));
  }
  return out;
}

const GRAY2 = ['0', '1'];
const GRAY4 = ['00', '01', '11', '10'];

function KmapGrid({
  variables,
  minterms,
  dontcares,
  activeGroup,
}: {
  variables: number;
  minterms: number[];
  dontcares: number[];
  activeGroup: number[] | null;
}) {
  const rowBits = variables === 4 ? GRAY4 : GRAY2;
  const colBits = variables === 2 ? GRAY2 : GRAY4;
  const rowLabel = variables === 2 ? 'A' : variables === 3 ? 'A' : 'AB';
  const colLabel = variables === 2 ? 'B' : variables === 3 ? 'BC' : 'CD';
  const highlight = new Set(activeGroup ?? []);
  const mSet = new Set(minterms);
  const dSet = new Set(dontcares);

  return (
    <div style={{ overflowX: 'auto', margin: '14px 0' }}>
      <table aria-label="Karnaugh map grid" style={{ borderCollapse: 'collapse' }}>
        <thead>
          <tr>
            <th scope="col" style={{ padding: '6px 10px', textAlign: 'left' }}>
              {rowLabel} \ {colLabel}
            </th>
            {colBits.map((cb) => (
              <th
                key={cb}
                scope="col"
                style={{
                  padding: '6px 12px',
                  fontFamily: 'ui-monospace, Consolas, monospace',
                  textAlign: 'center',
                }}
              >
                {cb}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rowBits.map((rb) => (
            <tr key={rb}>
              <th
                scope="row"
                style={{
                  padding: '6px 10px',
                  fontFamily: 'ui-monospace, Consolas, monospace',
                  textAlign: 'left',
                }}
              >
                {rb}
              </th>
              {colBits.map((cb) => {
                const idx = parseInt(rb + cb, 2);
                const cell = mSet.has(idx) ? '1' : dSet.has(idx) ? 'X' : '0';
                const inGroup = highlight.has(idx);
                return (
                  <td
                    key={cb}
                    style={{
                      border: inGroup ? '2px solid var(--sim-mark, #bb780b)' : '1px solid var(--sim-rule, #d5ddd9)',
                      background: inGroup ? '#fff6e0' : '#fff',
                      padding: '8px 14px',
                      textAlign: 'center',
                      fontFamily: 'ui-monospace, Consolas, monospace',
                      fontWeight: inGroup ? 700 : 400,
                      minWidth: 52,
                    }}
                  >
                    <div>{cell}</div>
                    <small style={{ fontSize: 11, color: '#6b7a78' }}>m{idx}</small>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const COLUMNS: StateColumn[] = [
  { key: 'group', label: 'Group' },
  { key: 'essential', label: 'Essential' },
  { key: 'expression', label: 'Expression' },
];

function KmapSimulator() {
  const [variables, setVariables] = useState(4);
  const [form, setForm] = useState<KmapForm>('sop');
  const [minText, setMinText] = useState('0, 2, 5, 7, 8, 10, 13, 15');
  const [dcText, setDcText] = useState('');

  const { trace, error } = useTrace(() => {
    const mins = parseList(minText);
    const dcs = parseList(dcText);
    if (mins === null || dcs === null) {
      throw new Error('Enter comma-separated integer indices (e.g. 0, 2, 5, 7).');
    }
    return kmapTrace(mins, dcs, variables, form);
  }, [variables, form, minText, dcText]);

  const stepper = useStepper(trace?.steps.length ?? 0);
  const step = trace?.steps[stepper.step] ?? trace?.steps[0];
  const st = (step?.state ?? {}) as {
    minterms?: number[];
    dontcares?: number[];
    group?: number[] | null;
    cover?: number[][] | null;
    expression?: string | null;
    variables?: number;
  };

  const activeCells = st.group ?? (st.cover ? st.cover.flat() : null);

  return (
    <>
      <h1>Karnaugh map minimiser</h1>
      <p>Plot minterms and don’t-cares on a 2–4 variable Gray-code K-map and step through prime implicant grouping.</p>

      <section>
        <div className="controls">
          <label>
            Variables
            <select value={variables} onChange={(e) => { setVariables(Number(e.target.value)); stepper.reset(); }}>
              <option value={2}>2 (A, B)</option>
              <option value={3}>3 (A, B, C)</option>
              <option value={4}>4 (A, B, C, D)</option>
            </select>
          </label>
          <label>
            Form
            <select value={form} onChange={(e) => { setForm(e.target.value as KmapForm); stepper.reset(); }}>
              <option value="sop">SOP (Sum of Products)</option>
              <option value="pos">POS (Product of Sums)</option>
            </select>
          </label>
          <label>
            Minterms (comma-separated)
            <input value={minText} onChange={(e) => { setMinText(e.target.value); stepper.reset(); }} />
          </label>
          <label>
            Don’t-cares (optional)
            <input value={dcText} onChange={(e) => { setDcText(e.target.value); stepper.reset(); }} />
          </label>
        </div>

        {error && <p className="sim-error" role="alert">{error}</p>}

        <div className="tabs" role="group" aria-label="Preset examples">
          <button type="button" aria-pressed="false" onClick={() => { setVariables(2); setForm('sop'); setMinText('0, 3'); setDcText(''); stepper.reset(); }}>
            2-var XOR-not
          </button>
          <button type="button" aria-pressed="false" onClick={() => { setVariables(3); setForm('sop'); setMinText('0, 2, 4, 5, 6'); setDcText('7'); stepper.reset(); }}>
            3-var with don’t-care
          </button>
          <button type="button" aria-pressed="false" onClick={() => { setVariables(4); setForm('sop'); setMinText('0, 2, 5, 7, 8, 10, 13, 15'); setDcText(''); stepper.reset(); }}>
            4-var wrap-around
          </button>
        </div>

        {trace && step && (
          <>
            <KmapGrid
              variables={st.variables ?? variables}
              minterms={st.minterms ?? []}
              dontcares={st.dontcares ?? []}
              activeGroup={activeCells}
            />

            <div className="why" aria-live="polite">
              <strong>{step.label}</strong>
              <p>{explain[step.explanation_key] ?? ''}</p>
              {st.expression !== null && st.expression !== undefined && (
                <p className="sim-result">
                  Minimal {form.toUpperCase()}: <code>{st.expression}</code>
                </p>
              )}
            </div>

            <StepBar stepper={stepper} label={step.label} />

            <StateTable
              caption="K-map grouping steps"
              steps={trace.steps}
              columns={COLUMNS}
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
  id: 'kmap',
  title: 'Karnaugh map (2–4 variables)',
  unit: 1,
  summary: 'Plot minterms and don’t-cares on a Gray-code K-map and step through SOP/POS prime implicant grouping.',
  experiments: [],
  component: KmapSimulator,
};
