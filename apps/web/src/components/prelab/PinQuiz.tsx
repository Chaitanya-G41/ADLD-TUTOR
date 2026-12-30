import { useEffect, useState } from 'react';
import { PIN_QUIZ_BANK } from '../../services/prelab';
import type { PreLabPinQuestion } from '../../types/domain';

function DipDiagram({
  question,
  revealAll,
}: {
  question: PreLabPinQuestion;
  revealAll: boolean;
}) {
  const half = question.pinCount / 2;
  const width = 340;
  const bodyTop = 26;
  const pinSpacing = 28;
  const height = bodyTop + half * pinSpacing + 22;

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label={`IC ${question.icNumber} ${question.pinCount}-pin DIP diagram`}
      style={{ maxWidth: '100%', height: 'auto', display: 'block', margin: '12px 0' }}
    >
      <rect
        x={100}
        y={bodyTop}
        width={140}
        height={half * pinSpacing}
        rx={6}
        fill="var(--bench-bg)"
        stroke="var(--bench-border)"
        strokeWidth={2}
      />
      <path
        d={`M 155 ${bodyTop} A 15 15 0 0 0 185 ${bodyTop}`}
        fill="none"
        stroke="var(--bench-muted)"
        strokeWidth={2}
      />
      <text
        x={170}
        y={bodyTop + (half * pinSpacing) / 2}
        textAnchor="middle"
        fill="var(--bench-text)"
        fontFamily="var(--font-mono)"
        fontSize={16}
        fontWeight={700}
      >
        IC {question.icNumber}
      </text>

      {Array.from({ length: half }, (_, idx) => {
        const leftPin = idx + 1;
        const rightPin = question.pinCount - idx;
        const y = bodyTop + 16 + idx * pinSpacing;
        const leftTarget = leftPin === question.targetPin;
        const rightTarget = rightPin === question.targetPin;
        const leftLabel =
          revealAll || !leftTarget ? question.pinLabels[leftPin] : '?';
        const rightLabel =
          revealAll || !rightTarget ? question.pinLabels[rightPin] : '?';

        return (
          <g key={idx}>
            <rect
              x={82}
              y={y - 7}
              width={18}
              height={14}
              fill={leftTarget ? 'var(--focus-ring)' : 'var(--surface-muted)'}
              stroke="var(--border-strong)"
            />
            <text
              x={110}
              y={y + 4}
              fill="var(--bench-muted)"
              fontFamily="var(--font-mono)"
              fontSize={11}
            >
              {leftPin}
            </text>
            <text
              x={76}
              y={y + 4}
              textAnchor="end"
              fill={leftTarget ? 'var(--accent)' : 'var(--text)'}
              fontFamily="var(--font-mono)"
              fontSize={11}
              fontWeight={leftTarget ? 700 : 400}
            >
              {leftLabel}
            </text>

            <rect
              x={240}
              y={y - 7}
              width={18}
              height={14}
              fill={rightTarget ? 'var(--focus-ring)' : 'var(--surface-muted)'}
              stroke="var(--border-strong)"
            />
            <text
              x={230}
              y={y + 4}
              textAnchor="end"
              fill="var(--bench-muted)"
              fontFamily="var(--font-mono)"
              fontSize={11}
            >
              {rightPin}
            </text>
            <text
              x={264}
              y={y + 4}
              textAnchor="start"
              fill={rightTarget ? 'var(--accent)' : 'var(--text)'}
              fontFamily="var(--font-mono)"
              fontSize={11}
              fontWeight={rightTarget ? 700 : 400}
            >
              {rightLabel}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

export function PinQuiz({ preferredPinId }: { preferredPinId?: string }) {
  const [index, setIndex] = useState(0);
  const [selected, setSelected] = useState('');
  const [checked, setChecked] = useState(false);

  useEffect(() => {
    if (!preferredPinId) return;
    const found = PIN_QUIZ_BANK.findIndex((item) => item.id === preferredPinId);
    if (found >= 0) {
      setIndex(found);
      setSelected('');
      setChecked(false);
    }
  }, [preferredPinId]);

  const question = PIN_QUIZ_BANK[index];
  const isCorrect = checked && selected === question.expectedChoice;

  function selectQuestion(nextIndex: number) {
    setIndex(nextIndex);
    setSelected('');
    setChecked(false);
  }

  return (
    <section className="card">
      <div className="controls" style={{ justifyContent: 'space-between' }}>
        <div>
          <p className="eyebrow">IC PIN IDENTIFICATION</p>
          <h2>
            IC {question.icNumber} — {question.icName}
          </h2>
        </div>
        <span className="badge neutral">
          {index + 1} / {PIN_QUIZ_BANK.length}
        </span>
      </div>

      <div className="split-grid">
        <div>
          <DipDiagram question={question} revealAll={checked} />
          <p style={{ fontSize: 13 }}>
            Target pin highlighted: <strong>Pin {question.targetPin}</strong> (notch marks
            Pin 1 top-left).
          </p>
        </div>

        <div className="table-list">
          <p>
            <strong>{question.prompt}</strong>
          </p>

          <fieldset className="choice-list">
            <legend className="sr-only">Pin identification options</legend>
            {question.choices.map((choice, idx) => (
              <label
                key={choice}
                className={`choice-item ${selected === choice ? 'selected' : ''}`}
              >
                <input
                  type="radio"
                  name={`pin-${question.id}`}
                  checked={selected === choice}
                  onChange={() => {
                    setSelected(choice);
                    setChecked(false);
                  }}
                />
                <span className="badge neutral">{String.fromCharCode(65 + idx)}</span>
                <span>{choice}</span>
              </label>
            ))}
          </fieldset>

          <div className="controls">
            <button
              type="button"
              disabled={!selected}
              onClick={() => setChecked(true)}
            >
              Check pin answer
            </button>
            <button
              type="button"
              className="secondary"
              disabled={index === 0}
              onClick={() => selectQuestion(index - 1)}
            >
              Previous IC
            </button>
            <button
              type="button"
              className="secondary"
              disabled={index >= PIN_QUIZ_BANK.length - 1}
              onClick={() => selectQuestion(index + 1)}
            >
              Next IC
            </button>
          </div>

          {checked && (
            <div className={`notice ${isCorrect ? 'success' : 'danger'}`} role="status">
              <p>
                <strong>{isCorrect ? 'Correct!' : 'Review pinout:'}</strong>{' '}
                {question.explanation}
              </p>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
