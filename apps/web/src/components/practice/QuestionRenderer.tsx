import { useState } from 'react';
import type { GradeVerdict, PracticeQuestion } from '../../types/domain';

interface QuestionRendererProps {
  question: PracticeQuestion;
  value: string | string[];
  onChange: (next: string | string[]) => void;
  verdict: GradeVerdict | null;
  disabled?: boolean;
}

const GRAY_2 = ['0', '1'];
const GRAY_4 = ['00', '01', '11', '10'];

function KMapGroupingRenderer({
  question,
  value,
  onChange,
  disabled,
}: {
  question: PracticeQuestion;
  value: string;
  onChange: (next: string) => void;
  disabled?: boolean;
}) {
  const spec = question.kmap ?? {
    variables: ['A', 'B', 'C', 'D'],
    minterms: [0, 2, 8, 10],
    dontCares: [],
  };
  const varCount = spec.variables.length;
  const rowBits = varCount <= 2 ? GRAY_2 : varCount === 3 ? GRAY_2 : GRAY_4;
  const colBits = varCount <= 2 ? GRAY_2 : GRAY_4;
  const rowLabels =
    varCount <= 2
      ? spec.variables[0]
      : varCount === 3
        ? spec.variables[0]
        : `${spec.variables[0]}${spec.variables[1]}`;
  const colLabels =
    varCount <= 2
      ? spec.variables[1] ?? 'B'
      : varCount === 3
        ? `${spec.variables[1]}${spec.variables[2]}`
        : `${spec.variables[2]}${spec.variables[3]}`;

  const [groups, setGroups] = useState<number[][]>([[]]);
  const [activeGroupIdx, setActiveGroupIdx] = useState(0);

  function toggleCell(minterm: number) {
    if (disabled) return;
    setGroups((prev) =>
      prev.map((cells, idx) => {
        if (idx !== activeGroupIdx) return cells;
        return cells.includes(minterm)
          ? cells.filter((m) => m !== minterm)
          : [...cells, minterm];
      }),
    );
  }

  function addGroup() {
    setGroups((prev) => {
      const next = [...prev, []];
      setActiveGroupIdx(next.length - 1);
      return next;
    });
  }

  function clearActiveGroup() {
    setGroups((prev) => prev.map((cells, idx) => (idx === activeGroupIdx ? [] : cells)));
  }

  const activeCells = groups[activeGroupIdx] ?? [];
  const isPowerOfTwo = activeCells.length > 0 && (activeCells.length & (activeCells.length - 1)) === 0;

  return (
    <div className="table-list">
      <div className="controls" style={{ justifyContent: 'space-between' }}>
        <div className="topic-meta">
          {groups.map((cells, idx) => (
            <button
              key={idx}
              type="button"
              className={idx === activeGroupIdx ? '' : 'secondary'}
              onClick={() => setActiveGroupIdx(idx)}
            >
              Group G{idx + 1} ({cells.length})
            </button>
          ))}
          <button type="button" className="ghost" onClick={addGroup} disabled={groups.length >= 6}>
            + Add group
          </button>
          <button type="button" className="ghost" onClick={clearActiveGroup}>
            Clear G{activeGroupIdx + 1}
          </button>
        </div>

        <span className={`badge ${activeCells.length === 0 ? 'neutral' : isPowerOfTwo ? 'success' : 'warn'}`}>
          {activeCells.length === 0
            ? 'Click 1-cells to form a group'
            : isPowerOfTwo
              ? `G${activeGroupIdx + 1}: valid size (${activeCells.length})`
              : `G${activeGroupIdx + 1}: size ${activeCells.length} is not a power of 2`}
        </span>
      </div>

      <div className="kmap-wrap">
        <table className="kmap-table" aria-label="Karnaugh map grid">
          <thead>
            <tr>
              <th scope="col" className="kmap-corner">
                {rowLabels} \ {colLabels}
              </th>
              {colBits.map((c) => (
                <th scope="col" key={c} className="mono">
                  {c}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rowBits.map((r) => (
              <tr key={r}>
                <th scope="row" className="mono">
                  {r}
                </th>
                {colBits.map((c) => {
                  const minterm = parseInt(`${r}${c}`, 2);
                  const isOne = spec.minterms.includes(minterm);
                  const isDontCare = spec.dontCares.includes(minterm);
                  const cellVal = isOne ? '1' : isDontCare ? 'X' : '0';
                  const memberGroups = groups
                    .map((cells, idx) => (cells.includes(minterm) ? `G${idx + 1}` : null))
                    .filter(Boolean) as string[];
                  const inActive = activeCells.includes(minterm);

                  return (
                    <td key={minterm}>
                      <button
                        type="button"
                        disabled={disabled}
                        className={`kmap-cell ${isOne ? 'is-one' : ''} ${inActive ? 'is-selected' : ''}`}
                        aria-pressed={inActive}
                        aria-label={`m${minterm} value ${cellVal}${memberGroups.length ? ` in ${memberGroups.join(', ')}` : ''}`}
                        onClick={() => toggleCell(minterm)}
                      >
                        <small className="kmap-idx">m{minterm}</small>
                        <strong className="mono">{cellVal}</strong>
                        {memberGroups.length > 0 && (
                          <span className="kmap-groups">{memberGroups.join(',')}</span>
                        )}
                      </button>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {question.choices && question.choices.length > 0 ? (
        <fieldset className="choice-list" disabled={disabled}>
          <legend className="field" style={{ marginBottom: 8 }}>
            Select the minimized expression matching your K-map groups:
          </legend>
          {question.choices.map((choice, idx) => (
            <label
              key={choice}
              className={`choice-item ${value === choice ? 'selected' : ''}`}
            >
              <input
                type="radio"
                name={`q-${question.id}`}
                checked={value === choice}
                onChange={() => onChange(choice)}
              />
              <span className="badge neutral">{String.fromCharCode(65 + idx)}</span>
              <span className="mono">{choice}</span>
            </label>
          ))}
        </fieldset>
      ) : (
        <label className="field">
          Minimized SOP / POS expression
          <input
            type="text"
            className="mono"
            disabled={disabled}
            placeholder="e.g. B'D' + AC"
            value={value}
            onChange={(e) => onChange(e.target.value)}
          />
        </label>
      )}
    </div>
  );
}

export function QuestionRenderer({
  question,
  value,
  onChange,
  verdict,
  disabled = false,
}: QuestionRendererProps) {
  const format =
    question.uiFormat ??
    (question.kind === 'choice'
      ? 'mcq'
      : question.kind === 'trace'
        ? 'trace'
        : 'standard');

  if (format === 'mcq') {
    const selected = typeof value === 'string' ? value : '';
    const choices = question.choices ?? [];
    return (
      <fieldset className="choice-list" disabled={disabled}>
        <legend className="sr-only">Choose one answer</legend>
        {choices.length === 0 ? (
          <label className="field">
            Answer choice
            <input
              type="text"
              value={selected}
              onChange={(e) => onChange(e.target.value)}
              placeholder="Enter choice"
            />
          </label>
        ) : (
          choices.map((choice, idx) => (
            <label
              key={choice}
              className={`choice-item ${selected === choice ? 'selected' : ''}`}
            >
              <input
                type="radio"
                name={`q-${question.id}`}
                checked={selected === choice}
                onChange={() => onChange(choice)}
              />
              <span className="badge neutral">{String.fromCharCode(65 + idx)}</span>
              <span>{choice}</span>
            </label>
          ))
        )}
      </fieldset>
    );
  }

  if (format === 'truth_table') {
    const spec = question.truthTable ?? {
      inputs: ['A', 'B'],
      outputLabel: 'Y',
      rows: [
        ['0', '0'],
        ['0', '1'],
        ['1', '0'],
        ['1', '1'],
      ],
    };
    const rowValues = Array.isArray(value)
      ? value
      : spec.rows.map(() => '0');

    function setRowCell(rowIndex: number, nextCell: string) {
      const next = spec.rows.map((_, idx) =>
        idx === rowIndex ? nextCell : rowValues[idx] ?? '0',
      );
      onChange(next);
    }

    return (
      <div className="kmap-wrap">
        <table className="truth-table" aria-label="Truth table fill">
          <thead>
            <tr>
              {spec.inputs.map((col) => (
                <th scope="col" key={col} className="mono">
                  {col}
                </th>
              ))}
              <th scope="col" className="mono">
                {spec.outputLabel}
              </th>
            </tr>
          </thead>
          <tbody>
            {spec.rows.map((inputs, rowIndex) => {
              const current = rowValues[rowIndex] ?? '0';
              const isWrongRow = verdict?.first_wrong_position === rowIndex;
              return (
                <tr key={rowIndex} className={isWrongRow ? 'row-wrong' : ''}>
                  {inputs.map((bit, colIdx) => (
                    <td key={colIdx} className="mono">
                      {bit}
                    </td>
                  ))}
                  <td>
                    <div className="controls" style={{ gap: 6 }}>
                      {['0', '1', 'X'].map((opt) => (
                        <button
                          key={opt}
                          type="button"
                          disabled={disabled}
                          className={current === opt ? '' : 'secondary'}
                          style={{ padding: '4px 10px', minWidth: 36 }}
                          aria-pressed={current === opt}
                          onClick={() => setRowCell(rowIndex, opt)}
                        >
                          {opt}
                        </button>
                      ))}
                      {isWrongRow && <span className="badge warn">First mismatch</span>}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    );
  }

  if (format === 'kmap') {
    return (
      <KMapGroupingRenderer
        question={question}
        value={typeof value === 'string' ? value : ''}
        onChange={onChange}
        disabled={disabled}
      />
    );
  }

  if (format === 'trace') {
    const expectedCount = Array.isArray(question.expected)
      ? question.expected.length
      : question.traceLabels?.length ?? 4;
    const labels =
      question.traceLabels ??
      Array.from({ length: expectedCount }, (_, idx) => `Step ${idx + 1}`);
    const values = Array.isArray(value)
      ? value
      : Array.from({ length: labels.length }, () => '');

    function setStepValue(idx: number, nextText: string) {
      const next = labels.map((_, i) => (i === idx ? nextText : values[i] ?? ''));
      onChange(next);
    }

    return (
      <div className="table-list">
        <div className="topics-grid" style={{ marginTop: 0 }}>
          {labels.map((label, idx) => {
            const isWrong = verdict?.first_wrong_position === idx;
            return (
              <label key={label} className="field">
                <span>
                  {label}{' '}
                  {isWrong && <span className="badge warn">First mismatch here</span>}
                </span>
                <input
                  type="text"
                  className={`mono ${isWrong ? 'input-wrong' : ''}`}
                  disabled={disabled}
                  placeholder="e.g. 1000"
                  value={values[idx] ?? ''}
                  onChange={(e) => setStepValue(idx, e.target.value)}
                />
              </label>
            );
          })}
        </div>
      </div>
    );
  }

  const scalar = typeof value === 'string' ? value : '';
  const placeholder =
    question.kind === 'binary'
      ? 'e.g. 1010 (or 0b1010)'
      : question.kind === 'hex'
        ? 'e.g. C0D00000 (or 0xC0D00000)'
        : 'Enter numeric value';

  return (
    <label className="field">
      <span>
        Your answer ({question.kind.toUpperCase()})
      </span>
      <input
        type="text"
        className="mono"
        disabled={disabled}
        placeholder={placeholder}
        value={scalar}
        onChange={(e) => onChange(e.target.value)}
      />
    </label>
  );
}
