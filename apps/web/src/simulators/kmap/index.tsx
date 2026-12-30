import { useState, useCallback } from 'react';
import { kmapTrace, checkKmap, type KmapForm, type KmapSpec } from '../../../../../packages/engines-ts/kmap';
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
  onCellClick,
}: {
  variables: number;
  minterms: number[];
  dontcares: number[];
  activeGroup: number[] | null;
  onCellClick: (minterm: number) => void;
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
                const isOne = mSet.has(idx);
                return (
                  <td
                    key={cb}
                    style={{
                      border: inGroup ? '2px solid var(--focus-ring, #bb780b)' : '1px solid var(--border, #d5ddd9)',
                      background: inGroup ? 'var(--warn-bg)' : isOne ? 'var(--success-bg)' : dSet.has(idx) ? 'var(--info-bg)' : 'var(--surface)',
                      color: inGroup ? 'var(--warn-text)' : isOne ? 'var(--success-text)' : 'var(--text)',
                      padding: '8px 14px',
                      textAlign: 'center',
                      fontFamily: 'ui-monospace, Consolas, monospace',
                      fontWeight: inGroup ? 700 : 400,
                      minWidth: 52,
                      cursor: 'pointer',
                    }}
                    onClick={() => onCellClick(idx)}
                    role="button"
                    tabIndex={0}
                    aria-label={`m${idx} = ${cell}${inGroup ? ' (in group)' : ''}`}
                    onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onCellClick(idx); } }}
                  >
                    <div>{cell}</div>
                    <small style={{ fontSize: 11, color: 'var(--text-muted)' }}>m{idx}</small>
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
  const [studentGroups, setStudentGroups] = useState<number[][]>([]);
  const [checkResult, setCheckResult] = useState<{ ok: boolean; message: string; category: string | null } | null>(null);
  const [checking, setChecking] = useState(false);

  const mins = parseList(minText);
  const dcs = parseList(dcText);

  const { trace, error } = useTrace(() => {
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

  const engineCells = st.group ?? (st.cover ? st.cover.flat() : null);

  function toggleCellInGroup(minterm: number, groupIdx: number) {
    setStudentGroups((prev) => {
      const next = prev.map((g, i) => i === groupIdx ? (g.includes(minterm) ? g.filter((m) => m !== minterm) : [...g, minterm]) : g);
      return next.filter((g) => g.length > 0);
    });
    setCheckResult(null);
  }

  function addGroup() {
    setStudentGroups((prev) => {
      if (prev.length >= 8) return prev;
      return [...prev, []];
    });
    setCheckResult(null);
  }

  function removeGroup(idx: number) {
    setStudentGroups((prev) => prev.filter((_, i) => i !== idx));
    setCheckResult(null);
  }

  async function runCheck() {
    if (!mins || !dcs) return;
    setChecking(true);
    try {
      const spec: KmapSpec = {
        minterms: mins,
        dontcares: dcs,
        variables,
        form,
        groups: studentGroups,
      };
      // checkKmap runs synchronously; wrap in timeout to keep UI responsive
      const result = checkKmap(spec, null);
      setCheckResult({
        ok: result.correct,
        message: result.correct
          ? 'Groups are valid and minimal.'
          : `Invalid: ${result.error_category ?? 'unknown error'}`,
        category: result.error_category,
      });
    } catch (e) {
      setCheckResult({ ok: false, message: `Check failed: ${(e as Error).message}`, category: null });
    } finally {
      setChecking(false);
    }
  }

  const allStudentCells = studentGroups.flat();

  return (
    <>
      <h1>Karnaugh map minimiser</h1>
      <p>Plot minterms and don’t-cares on a 2–4 variable Gray-code K-map. Click cells to build your own groups, then run the checker.</p>

      <section>
        <div className="controls">
          <label>
            Variables
            <select value={variables} onChange={(e) => { setVariables(Number(e.target.value)); setStudentGroups([]); stepper.reset(); }}>
              <option value={2}>2 (A, B)</option>
              <option value={3}>3 (A, B, C)</option>
              <option value={4}>4 (A, B, C, D)</option>
            </select>
          </label>
          <label>
            Form
            <select value={form} onChange={(e) => { setForm(e.target.value as KmapForm); setStudentGroups([]); stepper.reset(); }}>
              <option value="sop">SOP (Sum of Products)</option>
              <option value="pos">POS (Product of Sums)</option>
            </select>
          </label>
          <label>
            Minterms (comma-separated)
            <input value={minText} onChange={(e) => { setMinText(e.target.value); setStudentGroups([]); stepper.reset(); }} />
          </label>
          <label>
            Don’t-cares (optional)
            <input value={dcText} onChange={(e) => { setDcText(e.target.value); setStudentGroups([]); stepper.reset(); }} />
          </label>
          <button
            type="button"
            onClick={addGroup}
            disabled={studentGroups.length >= 8 || checking}
            style={{ marginLeft: '0.5rem', padding: '4px 10px', cursor: studentGroups.length >= 8 || checking ? 'not-allowed' : 'pointer' }}
          >
            + Add group
          </button>
        </div>

        {error && <p className="sim-error" role="alert">{error}</p>}

        {studentGroups.length > 0 && (
          <div style={{ marginBottom: '0.5rem', display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            {studentGroups.map((group, idx) => (
              <button
                key={idx}
                type="button"
                style={{ padding: '4px 10px', fontSize: '0.8rem', borderRadius: 4, border: '1px solid var(--border-strong)', background: 'var(--surface)', color: 'var(--text)', cursor: 'pointer' }}
                onClick={() => removeGroup(idx)}
              >
                Group {idx + 1} ({group.length}) ←
              </button>
            ))}
          </div>
        )}

        <div className="tabs" role="group" aria-label="Preset examples">
          <button type="button" aria-pressed="false" onClick={() => { setVariables(2); setForm('sop'); setMinText('0, 3'); setDcText(''); setStudentGroups([]); stepper.reset(); }}>
            2-var XOR-not
          </button>
          <button type="button" aria-pressed="false" onClick={() => { setVariables(3); setForm('sop'); setMinText('0, 2, 4, 5, 6'); setDcText('7'); setStudentGroups([]); stepper.reset(); }}>
            3-var with don’t-care
          </button>
          <button type="button" aria-pressed="false" onClick={() => { setVariables(4); setForm('sop'); setMinText('0, 2, 5, 7, 8, 10, 13, 15'); setDcText(''); setStudentGroups([]); stepper.reset(); }}>
            4-var wrap-around
          </button>
        </div>

        {trace && step && (
          <>
            <KmapGrid
              variables={st.variables ?? variables}
              minterms={st.minterms ?? []}
              dontcares={st.dontcares ?? []}
              activeGroup={allStudentCells.length > 0 ? allStudentCells : engineCells}
              onCellClick={(minterm) => {
                // Add to last group, or create new one
                setStudentGroups((prev) => {
                  if (prev.length === 0) return [[minterm]];
                  const last = [...prev];
                  const lastIdx = last.length - 1;
                  if (last[lastIdx].includes(minterm)) {
                    last[lastIdx] = last[lastIdx].filter((m) => m !== minterm);
                    if (last[lastIdx].length === 0) last.pop();
                  } else {
                    last[lastIdx] = [...last[lastIdx], minterm];
                  }
                  return last;
                });
                setCheckResult(null);
              }}
            />

            <div className="why" aria-live="polite">
              <strong>{step.label}</strong>
              <p>{explain[step.explanation_key] ?? ''}</p>
              {st.expression !== null && st.expression !== undefined && (
                <p className="sim-result">
                  Engine minimal {form.toUpperCase()}: <code>{st.expression}</code>
                </p>
              )}
            </div>

            <div style={{ marginTop: '0.75rem', display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
              <button
                type="button"
                onClick={runCheck}
                disabled={checking || studentGroups.length === 0}
                style={{ padding: '6px 12px', cursor: checking || studentGroups.length === 0 ? 'not-allowed' : 'pointer' }}
              >
                {checking ? 'Checking…' : 'Check my groups'}
              </button>
              {checkResult && (
                <span style={{
                  padding: '4px 10px', borderRadius: 4,
                  background: checkResult.ok ? 'var(--success-bg)' : 'var(--danger-bg)',
                  color: checkResult.ok ? 'var(--success-text)' : 'var(--danger-text)',
                  border: `1px solid ${checkResult.ok ? 'var(--success-border)' : 'var(--danger-border)'}`,
                  fontSize: '0.85rem',
                }}>
                  {checkResult.ok ? '✓ ' : '✗ '}{checkResult.message}
                </span>
              )}
            </div>

            <StepBar stepper={stepper} label={step.label} />

            <StateTable
              caption="K-map grouping steps (engine reference)"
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
