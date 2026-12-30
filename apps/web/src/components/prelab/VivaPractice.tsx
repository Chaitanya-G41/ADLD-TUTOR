import { useEffect, useState } from 'react';
import { VIVA_BANK } from '../../services/prelab';

export function VivaPractice({ preferredIc }: { preferredIc?: string }) {
  const [icFilter, setIcFilter] = useState<string>(preferredIc ?? 'ALL');
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [submitted, setSubmitted] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (preferredIc) {
      setIcFilter(preferredIc);
    }
  }, [preferredIc]);

  const icOptions = ['ALL', ...Array.from(new Set(VIVA_BANK.map((v) => v.icNumber)))];
  const items =
    icFilter === 'ALL'
      ? VIVA_BANK
      : VIVA_BANK.filter((v) => v.icNumber === icFilter);

  return (
    <section className="card">
      <div className="controls" style={{ justifyContent: 'space-between', marginBottom: 14 }}>
        <div>
          <p className="eyebrow">VIVA PRACTICE BANK</p>
          <h2 style={{ margin: 0 }}>Lab Viva Questions</h2>
        </div>

        <label className="field">
          Filter by IC
          <select value={icFilter} onChange={(e) => setIcFilter(e.target.value)}>
            {icOptions.map((ic) => (
              <option key={ic} value={ic}>
                {ic === 'ALL' ? 'All ICs & Experiments' : `IC ${ic}`}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="table-list">
        {items.map((item) => {
          const val = answers[item.id] ?? '';
          const isSubmitted = Boolean(submitted[item.id]);
          const mcqCorrect =
            item.kind === 'mcq' && isSubmitted && val === item.expectedAnswer;

          return (
            <div key={item.id} className="topic-item">
              <div className="topic-meta">
                <span className="badge">{item.icNumber}</span>
                <span className="badge neutral">{item.experiment}</span>
                <span className="badge neutral">
                  {item.kind === 'mcq' ? 'MCQ' : 'Short answer'}
                </span>
              </div>

              <strong style={{ marginTop: 6 }}>{item.prompt}</strong>

              {item.kind === 'mcq' && item.choices ? (
                <fieldset className="choice-list" style={{ marginTop: 8 }}>
                  <legend className="sr-only">{item.prompt}</legend>
                  {item.choices.map((choice) => (
                    <label
                      key={choice}
                      className={`choice-item ${val === choice ? 'selected' : ''}`}
                    >
                      <input
                        type="radio"
                        name={`viva-${item.id}`}
                        checked={val === choice}
                        onChange={() => {
                          setAnswers((prev) => ({ ...prev, [item.id]: choice }));
                          setSubmitted((prev) => ({ ...prev, [item.id]: false }));
                        }}
                      />
                      <span>{choice}</span>
                    </label>
                  ))}
                </fieldset>
              ) : (
                <textarea
                  rows={2}
                  aria-label={`Viva response for ${item.prompt}`}
                  placeholder="Write your viva explanation before checking the expected key..."
                  value={val}
                  onChange={(e) =>
                    setAnswers((prev) => ({ ...prev, [item.id]: e.target.value }))
                  }
                />
              )}

              <div className="controls">
                <button
                  type="button"
                  disabled={!val.trim()}
                  onClick={() => setSubmitted((prev) => ({ ...prev, [item.id]: true }))}
                >
                  Submit viva response
                </button>
              </div>

              {isSubmitted && (
                <div
                  className={`notice ${
                    item.kind === 'mcq' ? (mcqCorrect ? 'success' : 'danger') : ''
                  }`}
                  role="status"
                >
                  <p>
                    <strong>
                      {item.kind === 'mcq'
                        ? mcqCorrect
                          ? 'Correct!'
                          : `Expected: ${item.expectedAnswer}.`
                        : `Reference key: ${item.expectedAnswer}.`}
                    </strong>{' '}
                    {item.explanation}
                  </p>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
