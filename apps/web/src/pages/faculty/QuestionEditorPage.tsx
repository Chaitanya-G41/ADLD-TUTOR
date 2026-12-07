import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  getStoredFacultyQuestions,
  saveStoredFacultyQuestions,
  serializeToBackendJson,
} from '../../api/practice';
import { QuestionRenderer } from '../../components/practice/QuestionRenderer';
import { allTopics, misconceptions } from '../../content';
import { addLocalNotification } from '../../services/notifications';
import type {
  CourseOutcome,
  PracticeQuestion,
  QuestionKind,
  QuestionRendererKind,
} from '../../types/domain';

const ID_REGEX = /^U[1-5]-[A-Z0-9-]+$/;

function makeBlankQuestion(): PracticeQuestion {
  return {
    id: `U1-NEW-${String(Math.floor(100 + Math.random() * 900))}`,
    topic: allTopics[0]?.id ?? 'U1-SIGNED',
    stem: '',
    kind: 'binary',
    expected: '',
    difficulty: 1,
    co: 'CO1',
    hints: ['', '', '', ''],
    status: 'draft',
    ai_generated: false,
    ai_reviewed: true,
    version: 1,
    uiFormat: 'standard',
    choices: ['', '', '', ''],
    misconceptionId: undefined,
  };
}

export function QuestionEditorPage() {
  const [questions, setQuestions] = useState<PracticeQuestion[]>(() =>
    getStoredFacultyQuestions(),
  );
  const [draft, setDraft] = useState<PracticeQuestion>(() => makeBlankQuestion());
  const [previewAnswer, setPreviewAnswer] = useState<string | string[]>('');
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showExport, setShowExport] = useState(false);

  const idValid = ID_REGEX.test(draft.id.trim());
  const hintsValid =
    Array.isArray(draft.hints) &&
    draft.hints.length === 4 &&
    draft.hints.every((h) => h.trim().length > 0);
  const needsAiClearance = draft.ai_generated && !draft.ai_reviewed;

  function persistAll(next: PracticeQuestion[], statusText: string) {
    setQuestions(next);
    saveStoredFacultyQuestions(next);
    setMessage(statusText);
  }

  function handleHintChange(idx: number, value: string) {
    const current = draft.hints ?? ['', '', '', ''];
    const next = current.map((h, i) => (i === idx ? value : h)) as [
      string,
      string,
      string,
      string,
    ];
    setDraft({ ...draft, hints: next });
  }

  function handleSave(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setMessage(null);

    if (!idValid) {
      setError('Question ID must match ^U[1-5]-[A-Z0-9-]+$ (for example, U1-BOOTH-001).');
      return;
    }
    if (!draft.stem.trim()) {
      setError('Question stem is required.');
      return;
    }
    if (!hintsValid) {
      setError('All 4 progressive hints are required and cannot be empty.');
      return;
    }
    if (draft.status === 'published' && needsAiClearance) {
      setError('Clear the ai_generated faculty review checkbox before publishing.');
      return;
    }

    const expectedVal =
      draft.kind === 'trace'
        ? Array.isArray(draft.expected)
          ? draft.expected
          : String(draft.expected ?? '')
              .split(',')
              .map((s) => s.trim())
              .filter(Boolean)
        : String(draft.expected ?? '').trim();

    if (
      (Array.isArray(expectedVal) && expectedVal.length === 0) ||
      (!Array.isArray(expectedVal) && !expectedVal)
    ) {
      setError('Expected answer specification is required.');
      return;
    }

    const normalized: PracticeQuestion = {
      ...draft,
      id: draft.id.trim().toUpperCase(),
      stem: draft.stem.trim(),
      expected: expectedVal,
      choices:
        draft.kind === 'choice' || draft.uiFormat === 'kmap'
          ? (draft.choices ?? []).filter((c) => c.trim().length > 0)
          : undefined,
    };

    const exists = questions.some((q) => q.id === normalized.id);
    const next = exists
      ? questions.map((q) => (q.id === normalized.id ? normalized : q))
      : [normalized, ...questions];

    persistAll(
      next,
      `Saved ${normalized.id} (${normalized.status}). ${
        normalized.status === 'published'
          ? 'It is now visible in Student Practice.'
          : ''
      }`,
    );

    if (normalized.status === 'published') {
      addLocalNotification({
        kind: 'question-published',
        title: `New question published (${normalized.id})`,
        message: `${normalized.topic} · ${normalized.co}`,
        targetRoute: `/topic/${normalized.topic}?step=practice`,
      });
    }
  }

  function handleLoadForEdit(q: PracticeQuestion) {
    setDraft({
      ...q,
      hints: q.hints ?? ['', '', '', ''],
      choices: q.choices ?? ['', '', '', ''],
      ai_reviewed: q.ai_reviewed ?? !q.ai_generated,
    });
    setPreviewAnswer('');
    setError(null);
    setMessage(null);
  }

  function handleImportJson(text: string) {
    setError(null);
    try {
      const parsed = JSON.parse(text) as PracticeQuestion[];
      if (!Array.isArray(parsed)) throw new Error('JSON must be an array of questions.');
      const valid = parsed.filter(
        (item) =>
          item &&
          typeof item.id === 'string' &&
          ID_REGEX.test(item.id) &&
          Array.isArray(item.hints) &&
          item.hints.length === 4,
      );
      if (valid.length === 0) {
        throw new Error('No valid questions found in JSON array.');
      }
      const map = new Map<string, PracticeQuestion>();
      for (const item of [...questions, ...valid]) {
        map.set(item.id, item);
      }
      persistAll(Array.from(map.values()), `Imported ${valid.length} question(s).`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid JSON file.');
    }
  }

  return (
    <>
      <div className="topic-meta">
        <span className="role-chip">Faculty Portal</span>
        <span className="badge">Question Bank Editor</span>
      </div>
      <h1 style={{ marginTop: 10 }}>Faculty Question Editor</h1>
      <p>
        Author original CS234AI questions matching <code>apps/api/content.py</code>.
        Drafts stay hidden from students until AI review flags are cleared and status is
        set to <code>published</code>.
      </p>

      <div className="split-grid">
        <section className="card" style={{ margin: 0 }}>
          <div className="controls" style={{ justifyContent: 'space-between', marginBottom: 12 }}>
            <h2 style={{ margin: 0 }}>Question Spec</h2>
            <button
              type="button"
              className="secondary"
              onClick={() => {
                setDraft(makeBlankQuestion());
                setPreviewAnswer('');
              }}
            >
              + New blank question
            </button>
          </div>

          <form onSubmit={handleSave} className="table-list">
            <div className="controls">
              <label className="field" style={{ flex: 1 }}>
                Question ID (e.g. U1-BOOTH-001)
                <input
                  type="text"
                  className="mono"
                  value={draft.id}
                  onChange={(e) => setDraft({ ...draft, id: e.target.value.toUpperCase() })}
                />
              </label>

              <label className="field" style={{ flex: 1 }}>
                Topic
                <select
                  value={draft.topic}
                  onChange={(e) => setDraft({ ...draft, topic: e.target.value })}
                >
                  {allTopics.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.id} — {t.title}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="controls">
              <label className="field">
                Answer Kind
                <select
                  value={draft.kind}
                  onChange={(e) => {
                    const kind = e.target.value as QuestionKind;
                    setDraft({
                      ...draft,
                      kind,
                      uiFormat:
                        kind === 'choice'
                          ? 'mcq'
                          : kind === 'trace'
                            ? 'trace'
                            : 'standard',
                    });
                  }}
                >
                  <option value="binary">binary</option>
                  <option value="hex">hex</option>
                  <option value="numeric">numeric</option>
                  <option value="choice">choice (MCQ / K-map)</option>
                  <option value="trace">trace (sequence / truth-table)</option>
                </select>
              </label>

              <label className="field">
                UI Renderer
                <select
                  value={draft.uiFormat ?? 'standard'}
                  onChange={(e) =>
                    setDraft({ ...draft, uiFormat: e.target.value as QuestionRendererKind })
                  }
                >
                  <option value="standard">Standard input</option>
                  <option value="mcq">MCQ radio cards</option>
                  <option value="truth_table">Truth-table fill</option>
                  <option value="kmap">K-map grouping</option>
                  <option value="trace">Trace steps</option>
                </select>
              </label>

              <label className="field">
                CO Tag
                <select
                  value={draft.co}
                  onChange={(e) => setDraft({ ...draft, co: e.target.value as CourseOutcome })}
                >
                  {(['CO1', 'CO2', 'CO3', 'CO4', 'CO5'] as CourseOutcome[]).map((co) => (
                    <option key={co} value={co}>
                      {co}
                    </option>
                  ))}
                </select>
              </label>

              <label className="field">
                Difficulty
                <select
                  value={draft.difficulty}
                  onChange={(e) =>
                    setDraft({ ...draft, difficulty: Number(e.target.value) as 1 | 2 | 3 })
                  }
                >
                  <option value={1}>1 — Recall / single step</option>
                  <option value={2}>2 — Multi-step trace</option>
                  <option value={3}>3 — Synthesis / edge case</option>
                </select>
              </label>
            </div>

            <label className="field">
              Original Question Stem
              <textarea
                rows={3}
                placeholder="Write original wording (never copy textbook exercises verbatim)..."
                value={draft.stem}
                onChange={(e) => setDraft({ ...draft, stem: e.target.value })}
              />
            </label>

            <label className="field">
              Expected Answer {draft.kind === 'trace' ? '(comma-separated sequence)' : ''}
              <input
                type="text"
                className="mono"
                placeholder={draft.kind === 'trace' ? '1000, 1100, 1110, 1111' : 'e.g. C0D00000'}
                value={
                  Array.isArray(draft.expected)
                    ? draft.expected.join(', ')
                    : draft.expected ?? ''
                }
                onChange={(e) => setDraft({ ...draft, expected: e.target.value })}
              />
            </label>

            {(draft.kind === 'choice' || draft.uiFormat === 'mcq' || draft.uiFormat === 'kmap') && (
              <div className="topic-item">
                <strong>MCQ / Expression Choices</strong>
                {(draft.choices ?? ['', '', '', '']).map((choice, idx) => (
                  <input
                    key={idx}
                    type="text"
                    placeholder={`Choice ${idx + 1}`}
                    value={choice}
                    onChange={(e) => {
                      const list = [...(draft.choices ?? ['', '', '', ''])];
                      list[idx] = e.target.value;
                      setDraft({ ...draft, choices: list });
                    }}
                  />
                ))}
              </div>
            )}

            <label className="field">
              Linked Misconception Card (optional)
              <select
                value={draft.misconceptionId ?? ''}
                onChange={(e) =>
                  setDraft({ ...draft, misconceptionId: e.target.value || undefined })
                }
              >
                <option value="">None</option>
                {misconceptions.map((card) => (
                  <option key={card.id} value={card.id}>
                    {card.id} — {card.title}
                  </option>
                ))}
              </select>
            </label>

            <div className="topic-item">
              <strong>4-Level Hint Editor (all 4 non-empty required)</strong>
              {[
                'Level 1 (Concept nudge)',
                'Level 2 (Formula / rule)',
                'Level 3 (Intermediate step)',
                'Level 4 (Full worked solution)',
              ].map((label, idx) => (
                <label key={label} className="field">
                  {label}
                  <textarea
                    rows={2}
                    value={draft.hints?.[idx] ?? ''}
                    onChange={(e) => handleHintChange(idx, e.target.value)}
                  />
                </label>
              ))}
            </div>

            <div className="topic-item">
              <div className="controls">
                <label className="checkbox-row">
                  <input
                    type="checkbox"
                    checked={draft.ai_generated}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        ai_generated: e.target.checked,
                        ai_reviewed: e.target.checked ? false : true,
                      })
                    }
                  />
                  <span>Flagged as ai_generated draft</span>
                </label>

                {draft.ai_generated && (
                  <label className="checkbox-row">
                    <input
                      type="checkbox"
                      checked={Boolean(draft.ai_reviewed)}
                      onChange={(e) => setDraft({ ...draft, ai_reviewed: e.target.checked })}
                    />
                    <span>Faculty verified &amp; cleared AI review flag</span>
                  </label>
                )}
              </div>

              <label className="field" style={{ marginTop: 10 }}>
                Publication Status
                <select
                  value={draft.status}
                  onChange={(e) =>
                    setDraft({ ...draft, status: e.target.value as 'draft' | 'published' })
                  }
                >
                  <option value="draft">draft (faculty only)</option>
                  <option value="published">published (visible to students)</option>
                </select>
              </label>
            </div>

            {error && (
              <div className="notice danger" role="alert">
                <p>{error}</p>
              </div>
            )}
            {message && (
              <div className="notice success" role="status">
                <p>{message}</p>
              </div>
            )}

            <div className="controls">
              <button type="submit">Save question</button>
              <button
                type="button"
                className="secondary"
                onClick={() => setShowExport(!showExport)}
              >
                {showExport ? 'Hide JSON export' : 'Export / Import JSON'}
              </button>
              <Link className="button ghost" to="/practice">
                Open Student Practice
              </Link>
            </div>
          </form>
        </section>

        <div className="table-list">
          <section className="card" style={{ margin: 0 }}>
            <p className="eyebrow">ANSWER-KEY PREVIEW</p>
            <h2>Student View + Key</h2>
            <div className="topic-meta" style={{ marginBottom: 10 }}>
              <span className="badge">{draft.id || 'NO-ID'}</span>
              <span className="badge neutral">{draft.co}</span>
              <span className="badge neutral">Difficulty {draft.difficulty}</span>
              {needsAiClearance && (
                <span className="badge warn">AI review required</span>
              )}
            </div>
            <p>
              <strong>{draft.stem || 'Enter a question stem to preview...'}</strong>
            </p>
            <QuestionRenderer
              question={draft}
              value={previewAnswer}
              onChange={setPreviewAnswer}
              verdict={null}
            />
            <div className="notice" style={{ marginTop: 14 }}>
              <p>
                <strong>Server Answer Key (hidden from students):</strong>{' '}
                <code>
                  {Array.isArray(draft.expected)
                    ? draft.expected.join(', ')
                    : draft.expected || '(empty)'}
                </code>
              </p>
            </div>
          </section>

          {showExport && (
            <section className="card" style={{ margin: 0 }}>
              <p className="eyebrow">BULK JSON EXPORT &amp; IMPORT</p>
              <h3>Validate with import_content.py</h3>
              <p style={{ fontSize: 13 }}>
                Export matches <code>apps/api/content.py</code>. Validate with{' '}
                <code>python apps/api/import_content.py &lt;file.json&gt;</code>.
              </p>
              <textarea
                rows={7}
                className="mono"
                readOnly
                value={serializeToBackendJson(questions.length ? questions : [draft])}
              />
              <label className="field" style={{ marginTop: 12 }}>
                Import JSON file
                <input
                  type="file"
                  accept="application/json"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    file.text().then(handleImportJson);
                  }}
                />
              </label>
            </section>
          )}

          <section className="card" style={{ margin: 0 }}>
            <p className="eyebrow">SAVED QUESTIONS ({questions.length})</p>
            {questions.length === 0 ? (
              <p style={{ margin: 0 }}>
                No locally authored questions saved yet. Save a question on the left to
                preview or publish it.
              </p>
            ) : (
              <div className="table-list">
                {questions.map((q) => (
                  <button
                    key={q.id}
                    type="button"
                    className="chapter-btn"
                    onClick={() => handleLoadForEdit(q)}
                  >
                    <span className={`badge ${q.status === 'published' ? 'success' : 'neutral'}`}>
                      {q.status}
                    </span>
                    <span className="mono">{q.id}</span>
                    <span>{q.stem.slice(0, 48)}...</span>
                  </button>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </>
  );
}
