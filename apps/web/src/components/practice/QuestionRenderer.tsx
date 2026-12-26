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

export function parseMcqFromStem(stem: string): {
  prompt: string;
  options: { value: string; label: string }[];
} {
  const match = stem.match(/(?:^|\n\n|\s+)Options:\s*(?=[A-D]\))/);
  if (!match || match.index === undefined) {
    return { prompt: stem, options: [] };
  }
  const prompt = stem.slice(0, match.index).trimEnd();
  const rest = stem.slice(match.index + match[0].length);
  const rawEntries = rest.includes('\n')
    ? rest.split('\n')
    : rest.split(/\s*\|\s*(?=[A-D]\))/);

  const options = rawEntries
    .map((l) => l.trim())
    .filter(Boolean)
    .map((line) => {
      const m = line.match(/^([A-D])\)\s*(.+)$/);
      return m ? { value: m[1], label: m[2].trim() } : null;
    })
    .filter((x): x is { value: string; label: string } => x !== null);

  return { prompt, options };
}

export function inferTraceStepCount(question: PracticeQuestion): number {
  if (Array.isArray(question.expected)) return question.expected.length;
  if (question.traceLabels) return question.traceLabels.length;
  const m = question.stem.match(/\b([2-6])\s+(?:states|quotient|recoded|popped|outputs|steps|micro-steps|carries|rows|values|rising)\b/i);
  if (m) return Number(m[1]);
  return 4;
}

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
  const isPowerOfTwo =
    activeCells.length > 0 && (activeCells.length & (activeCells.length - 1)) === 0;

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
          <button
            type="button"
            className="ghost"
            onClick={addGroup}
            disabled={groups.length >= 6}
          >
            + Add group
          </button>
          <button type="button" className="ghost" onClick={clearActiveGroup}>
            Clear G{activeGroupIdx + 1}
          </button>
        </div>

        <span
          className={`badge ${
            activeCells.length === 0 ? 'neutral' : isPowerOfTwo ? 'success' : 'warn'
          }`}
        >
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
                        className={`kmap-cell ${isOne ? 'is-one' : ''} ${
                          inActive ? 'is-selected' : ''
                        }`}
                        aria-pressed={inActive}
                        aria-label={`m${minterm} value ${cellVal}${
                          memberGroups.length ? ` in ${memberGroups.join(', ')}` : ''
                        }`}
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
    const parsedFromStem = parseMcqFromStem(question.stem);
    const expectedIsTf =
      typeof question.expected === 'string' &&
      /^(true|false)$/i.test(question.expected.trim());
    const stemAsksTf = /\btrue\s*(?:or|\/)\s*false\b|\(t\/f\)/i.test(question.stem);
    const parsedIsTf =
      parsedFromStem.options.length === 2 &&
      parsedFromStem.options.every((o) => /^(true|false)$/i.test(o.label.trim()));
    const choicesIsTf =
      Boolean(question.choices) &&
      question.choices!.length === 2 &&
      question.choices!.every((c) => /^(true|false)$/i.test(c.trim()));

    const isTrueFalse =
      choicesIsTf ||
      (expectedIsTf && (parsedFromStem.options.length === 0 || parsedIsTf)) ||
      (parsedFromStem.options.length === 0 && stemAsksTf);

    const options = isTrueFalse
      ? [
          { value: 'True', letter: '', label: 'True' },
          { value: 'False', letter: '', label: 'False' },
        ]
      : question.choices && question.choices.length > 0
        ? question.choices.map((c, idx) => ({
            value: c,
            letter: String.fromCharCode(65 + idx),
            label: c,
          }))
        : parsedFromStem.options.map((opt) => ({
            value: opt.value,
            letter: opt.value,
            label: opt.label,
          }));

    return (
      <fieldset className="choice-list" disabled={disabled}>
        <legend className="sr-only">
          {isTrueFalse ? 'Choose True or False' : 'Choose one answer'}
        </legend>
        {options.length === 0 ? (
          <label className="field">
            Your answer
            <input
              type="text"
              value={selected}
              onChange={(e) => onChange(e.target.value)}
              placeholder="Enter your answer"
            />
          </label>
        ) : (
          options.map((opt) => {
            const checked = isTrueFalse
              ? selected.trim().toLowerCase() === opt.value.toLowerCase()
              : selected === opt.value;
            return (
              <label
                key={opt.value}
                className={`choice-item ${checked ? 'selected' : ''}`}
              >
                <input
                  type="radio"
                  name={`q-${question.id}`}
                  checked={checked}
                  onChange={() => onChange(opt.value)}
                />
                {opt.letter && <span className="badge neutral">{opt.letter}</span>}
                <span>{opt.label}</span>
              </label>
            );
          })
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
    const rowValues = Array.isArray(value) ? value : spec.rows.map(() => '0');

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
    const inferredCount = inferTraceStepCount(question);
    const values =
      Array.isArray(value) && value.length > 0
        ? value
        : Array.from({ length: inferredCount }, () => '');

    function setStepValue(idx: number, nextText: string) {
      const next = values.map((v, i) => (i === idx ? nextText : v));
      onChange(next);
    }

    return (
      <div className="table-list">
        <div className="topics-grid" style={{ marginTop: 0 }}>
          {values.map((val, idx) => {
            const label = question.traceLabels?.[idx] ?? `Step ${idx + 1}`;
            const isWrong = verdict?.first_wrong_position === idx;
            return (
              <label key={idx} className="field">
                <span>
                  {label}{' '}
                  {isWrong && <span className="badge warn">First mismatch here</span>}
                </span>
                <input
                  type="text"
                  className={`mono ${isWrong ? 'input-wrong' : ''}`}
                  disabled={disabled}
                  placeholder="e.g. 1000"
                  value={val}
                  onChange={(e) => setStepValue(idx, e.target.value)}
                />
              </label>
            );
          })}
        </div>
        <div className="controls" style={{ gap: 8 }}>
          <button
            type="button"
            className="ghost"
            disabled={disabled || values.length >= 8}
            onClick={() => onChange([...values, ''])}
          >
            + Add step
          </button>
          <button
            type="button"
            className="ghost"
            disabled={disabled || values.length <= 2}
            onClick={() => onChange(values.slice(0, -1))}
          >
            - Remove step
          </button>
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
      <span>Your answer ({question.kind.toUpperCase()})</span>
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
