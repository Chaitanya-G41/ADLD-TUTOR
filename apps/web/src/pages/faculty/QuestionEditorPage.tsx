import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  fetchFacultyQuestions,
  importFacultyCsv,
  publishFacultyQuestion,
  saveFacultyQuestion,
  serializeToBackendJson,
} from '../../api/practice';
import { FacultyRoleGate } from '../../components/faculty/FacultyRoleGate';
import {
  parseMcqFromStem,
  QuestionRenderer,
} from '../../components/practice/QuestionRenderer';
import { allTopics, misconceptions } from '../../content';
import { refreshNotifications } from '../../services/notifications';
import { normalizeAnyCsvForBackend } from '../../utils/csvQuestionImport';
import type {
  AuthSession,
  CourseOutcome,
  PracticeQuestion,
  QuestionKind,
} from '../../types/domain';

interface QuestionEditorPageProps {
  session: AuthSession | null;
}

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

function buildStemForSave(stem: string, kind: QuestionKind, choices: string[]): string {
  const trimmed = stem.trim();
  if (kind !== 'choice') return trimmed;
  const nonEmpty = choices.map((c) => c.trim()).filter(Boolean);
  if (nonEmpty.length === 0) return trimmed;
  const parsed = parseMcqFromStem(trimmed);
  const basePrompt = parsed.prompt.trim();
  const formattedChoices = nonEmpty
    .slice(0, 4)
    .map((c, idx) => `${String.fromCharCode(65 + idx)}) ${c}`)
    .join('\n');
  return `${basePrompt}\n\nOptions:\n${formattedChoices}`;
}

export function QuestionEditorPage({ session }: QuestionEditorPageProps) {
  const [questions, setQuestions] = useState<PracticeQuestion[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [filterStatus, setFilterStatus] = useState<'all' | 'draft' | 'published' | 'ai'>('all');
  const [filterTopic, setFilterTopic] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  const [draft, setDraft] = useState<PracticeQuestion>(() => makeBlankQuestion());
  const [previewAnswer, setPreviewAnswer] = useState<string | string[]>('');
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showExport, setShowExport] = useState(true);
  const [csvText, setCsvText] = useState('');
  const [dragActive, setDragActive] = useState(false);
  const [bulkStatus, setBulkStatus] = useState<{ kind: 'success' | 'danger'; text: string } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  async function reloadQuestions() {
    setLoading(true);
    const res = await fetchFacultyQuestions();
    setQuestions(res.questions);
    if (res.error) {
      setError(res.error);
    }
    setLoading(false);
  }

  useEffect(() => {
    if (session?.role === 'faculty' || session?.role === 'admin' || session?.role === 'ta') {
      reloadQuestions();
    } else {
      setLoading(false);
    }
  }, [session?.role]);

  const idValid = ID_REGEX.test(draft.id.trim());
  const hintsValid =
    Array.isArray(draft.hints) &&
    draft.hints.length === 4 &&
    draft.hints.every((h) => h.trim().length > 0);
  const needsAiClearance = draft.ai_generated && !draft.ai_reviewed;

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

  async function handleSave(event: FormEvent) {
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
      setError('Check "Faculty verified & cleared AI review flag" before publishing.');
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

    if (!Array.isArray(expectedVal)) {
      if (draft.kind === 'binary' && !/^[01\s_-]+$/.test(expectedVal)) {
        setError('Binary answer keys must contain only 0 and 1 bits.');
        return;
      }
      if (draft.kind === 'hex' && !/^[0-9A-Fa-f\s]+$/.test(expectedVal)) {
        setError('Hex answer keys must contain only hexadecimal digits (0-9, A-F).');
        return;
      }
      if (draft.kind === 'numeric' && Number.isNaN(Number(expectedVal))) {
        setError('Numeric answer keys must be a valid base-10 number.');
        return;
      }
    }

    const combinedStem = buildStemForSave(
      draft.stem,
      draft.kind,
      draft.choices ?? [],
    );

    const payload: PracticeQuestion = {
      id: draft.id.trim().toUpperCase(),
      topic: draft.topic,
      stem: combinedStem,
      kind: draft.kind,
      expected: expectedVal,
      difficulty: draft.difficulty,
      co: draft.co,
      hints: draft.hints,
      // Save initial payload as draft when publishing so /publish handles release + AI clearance audit log cleanly.
      status: draft.status === 'published' ? 'draft' : 'draft',
      ai_generated: draft.ai_generated,
      version: Math.max(1, draft.version || 1),
    };

    setSaving(true);
    const upsertRes = await saveFacultyQuestion(payload);
    if (!upsertRes.ok || !upsertRes.question) {
      setSaving(false);
      setError(upsertRes.error ?? 'Failed to save question to backend.');
      return;
    }

    let finalQuestion = upsertRes.question;
    if (draft.status === 'published') {
      const pubRes = await publishFacultyQuestion(
        finalQuestion.id,
        Boolean(draft.ai_generated && draft.ai_reviewed),
      );
      if (!pubRes.ok || !pubRes.question) {
        setSaving(false);
        setError(pubRes.error ?? 'Saved draft, but publish failed.');
        await reloadQuestions();
        return;
      }
      finalQuestion = pubRes.question;
      refreshNotifications();
    }

    setSaving(false);
    await reloadQuestions();
    handleLoadForEdit(finalQuestion);
    setMessage(
      `Saved ${finalQuestion.id} (${finalQuestion.status}) to backend database.`,
    );
  }

  async function handleQuickPublish(q: PracticeQuestion) {
    setError(null);
    setMessage(null);
    setSaving(true);
    const res = await publishFacultyQuestion(q.id, q.ai_generated);
    setSaving(false);
    if (!res.ok || !res.question) {
      setError(res.error ?? `Could not publish ${q.id}.`);
      return;
    }
    await reloadQuestions();
    setMessage(`Published ${res.question.id} and cleared AI draft review flag.`);
  }

  function handleLoadForEdit(q: PracticeQuestion) {
    const parsed = q.kind === 'choice' ? parseMcqFromStem(q.stem) : null;
    const loadedChoices = parsed && parsed.options.length > 0
      ? [
          parsed.options[0]?.label ?? '',
          parsed.options[1]?.label ?? '',
          parsed.options[2]?.label ?? '',
          parsed.options[3]?.label ?? '',
        ]
      : q.choices ?? ['', '', '', ''];

    setDraft({
      ...q,
      stem: parsed && parsed.options.length > 0 ? parsed.prompt : q.stem,
      hints: q.hints ?? ['', '', '', ''],
      choices: loadedChoices,
      ai_reviewed: q.ai_reviewed ?? !q.ai_generated,
      uiFormat:
        q.uiFormat ??
        (q.kind === 'choice' ? 'mcq' : q.kind === 'trace' ? 'trace' : 'standard'),
    });
    setPreviewAnswer('');
    setError(null);
    setMessage(null);
  }

  async function importCsvString(rawCsv: string, sourceLabel?: string) {
    setError(null);
    setMessage(null);
    setBulkStatus(null);
    const cleaned = rawCsv.replace(/^\uFEFF/, '').trim();
    if (!cleaned) {
      const msg = 'Paste or drop a non-empty CSV file before importing.';
      setError(msg);
      setBulkStatus({ kind: 'danger', text: msg });
      return;
    }
    const normalized = normalizeAnyCsvForBackend(cleaned, questions);
    if (!normalized.ok || !normalized.canonicalCsv) {
      const msg = normalized.error ?? 'Could not understand this CSV format.';
      setError(msg);
      setBulkStatus({ kind: 'danger', text: msg });
      return;
    }
    setSaving(true);
    const res = await importFacultyCsv(normalized.canonicalCsv);
    setSaving(false);
    if (!res.ok) {
      const msg = res.error ?? 'CSV import failed.';
      setError(msg);
      setBulkStatus({ kind: 'danger', text: msg });
      return;
    }
    setCsvText('');
    await reloadQuestions();
    const okMsg = `Imported ${res.imported ?? 0} question(s)${sourceLabel ? ` from ${sourceLabel}` : ''} into Backend Question Bank (as draft). Click Publish below to make them visible in Practice.`;
    setMessage(okMsg);
    setBulkStatus({ kind: 'success', text: okMsg });
  }

  async function handleCsvImport() {
    await importCsvString(csvText);
  }

  async function handleBulkFile(file: File) {
    setBulkStatus(null);
    try {
      const name = file.name.toLowerCase();
      const raw = (await file.text()).replace(/^\uFEFF/, '');
      if (name.endsWith('.json') || raw.trimStart().startsWith('[')) {
        await handleImportJson(raw);
        return;
      }
      if (name.endsWith('.csv') || file.type.includes('csv') || raw.includes(',') || raw.includes(';')) {
        setCsvText(raw);
        await importCsvString(raw, file.name);
        return;
      }
      const msg = `Unsupported file "${file.name}". Please drop a .csv or .json question file.`;
      setError(msg);
      setBulkStatus({ kind: 'danger', text: msg });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to read uploaded file.';
      setError(msg);
      setBulkStatus({ kind: 'danger', text: msg });
    }
  }

  function handleDownloadSampleCsv() {
    const sample = [
      'id,topic,stem,kind,expected,difficulty,co,hint1,hint2,hint3,hint4',
      'U1-SIGNED-SAMPLE1,U1-SIGNED,"Convert +5 to 4-bit 2\'s complement binary.",binary,0101,1,CO1,"Write +5 in binary","Pad to 4 bits","Positive MSB is 0","Answer is 0101"',
    ].join('\n') + '\n';
    const blob = new Blob([sample], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'adld-question-template.csv';
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handleImportJson(text: string) {
    setError(null);
    setMessage(null);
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
      setSaving(true);
      let importedCount = 0;
      for (const item of valid) {
        const res = await saveFacultyQuestion(item);
        if (res.ok) importedCount += 1;
      }
      setSaving(false);
      await reloadQuestions();
      const okMsg = `Upserted ${importedCount} / ${valid.length} question(s) to backend.`;
      setMessage(okMsg);
      setBulkStatus({ kind: 'success', text: okMsg });
    } catch (err) {
      setSaving(false);
      const errMsg = err instanceof Error ? err.message : 'Invalid JSON file.';
      setError(errMsg);
      setBulkStatus({ kind: 'danger', text: errMsg });
    }
  }

  const uncoveredTopics = allTopics.filter(
    (topic) => !questions.some((q) => q.topic === topic.id),
  );

  function buildUncoveredCsvTemplate(): string {
    const esc = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
    const rows = ['id,topic,stem,kind,expected,difficulty,co,hint1,hint2,hint3,hint4'];
    for (const t of uncoveredTopics) {
      rows.push(
        [
          `${t.id}-01`,
          t.id,
          `[FACULTY AUTHORING TODO] Replace with original CS234AI question for ${t.id} (${t.title}).`,
          'numeric',
          '0',
          1,
          t.co,
          `[TODO Hint 1: Conceptual recall for ${t.title}]`,
          '[TODO Hint 2: Method / formula hint]',
          '[TODO Hint 3: Worked intermediate check]',
          '[TODO Hint 4: Final verification check]',
        ]
          .map(esc)
          .join(','),
      );
    }
    return `${rows.join('\n')}\n`;
  }

  function handleDownloadUncoveredTemplate() {
    const blob = new Blob([buildUncoveredCsvTemplate()], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'cs234ai-uncovered-topics-template.csv';
    a.click();
    URL.revokeObjectURL(url);
  }

  const visibleQuestions = questions.filter((q) => {
    if (filterStatus === 'draft' && q.status !== 'draft') return false;
    if (filterStatus === 'published' && q.status !== 'published') return false;
    if (filterStatus === 'ai' && !q.ai_generated) return false;
    if (filterTopic !== 'ALL' && q.topic !== filterTopic) return false;
    if (searchQuery.trim()) {
      const term = searchQuery.trim().toLowerCase();
      return (
        q.id.toLowerCase().includes(term) ||
        q.topic.toLowerCase().includes(term) ||
        q.stem.toLowerCase().includes(term)
      );
    }
    return true;
  });

  const previewQuestion: PracticeQuestion = {
    ...draft,
    stem: buildStemForSave(draft.stem, draft.kind, draft.choices ?? []),
    choices: undefined,
    uiFormat:
      draft.kind === 'choice' ? 'mcq' : draft.kind === 'trace' ? 'trace' : 'standard',
  };

  return (
    <FacultyRoleGate session={session}>
      <div className="topic-meta">
        <span className="role-chip">Faculty Portal</span>
        <span className="badge">Authoritative Question Bank</span>
        <span className="badge neutral">{questions.length} in backend</span>
      </div>
      <h1 style={{ marginTop: 10 }}>Faculty Question Editor</h1>
      <p>
        Author, review, and publish CS234AI questions directly to{' '}
        <code>/api/faculty/questions</code> matching <code>apps/api/content.py</code>.
        Drafts and unreviewed <code>ai_generated</code> questions remain hidden from
        students until explicitly published.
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
                setError(null);
                setMessage(null);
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
                  <option value="choice">choice (MCQ)</option>
                  <option value="trace">trace (sequence / truth-table)</option>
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

            {draft.kind === 'choice' && (
              <div className="topic-item">
                <strong>MCQ Choices (stored in backend stem as A–D options)</strong>
                {(draft.choices ?? ['', '', '', '']).map((choice, idx) => (
                  <label key={idx} className="field">
                    Option {String.fromCharCode(65 + idx)}
                    <input
                      type="text"
                      placeholder={`Choice ${String.fromCharCode(65 + idx)}`}
                      value={choice}
                      onChange={(e) => {
                        const list = [...(draft.choices ?? ['', '', '', ''])];
                        list[idx] = e.target.value;
                        setDraft({ ...draft, choices: list });
                      }}
                    />
                  </label>
                ))}
              </div>
            )}

            <label className="field">
              Expected Answer{' '}
              {draft.kind === 'trace'
                ? '(comma-separated sequence)'
                : draft.kind === 'choice'
                  ? '(Option letter A, B, C, or D)'
                  : ''}
              <input
                type="text"
                className="mono"
                placeholder={
                  draft.kind === 'trace'
                    ? '1000, 1100, 1110, 1111'
                    : draft.kind === 'choice'
                      ? 'B'
                      : 'e.g. C0D00000'
                }
                value={
                  Array.isArray(draft.expected)
                    ? draft.expected.join(', ')
                    : draft.expected ?? ''
                }
                onChange={(e) => setDraft({ ...draft, expected: e.target.value })}
              />
            </label>

            <label className="field">
              Reference Misconception Card (for preview check)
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
              <button type="submit" disabled={saving}>
                {saving
                  ? 'Saving to backend...'
                  : draft.status === 'published'
                    ? 'Save & Publish to Backend'
                    : 'Save Draft to Backend'}
              </button>
              <button
                type="button"
                className="secondary"
                onClick={() => setShowExport(!showExport)}
              >
                {showExport ? 'Hide Bulk JSON / CSV' : 'Bulk JSON / CSV Import'}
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
            <p style={{ whiteSpace: 'pre-wrap' }}>
              <strong>{draft.stem || 'Enter a question stem to preview...'}</strong>
            </p>
            <QuestionRenderer
              question={previewQuestion}
              value={previewAnswer}
              onChange={setPreviewAnswer}
              verdict={null}
            />
            <div className="notice" style={{ marginTop: 14 }}>
              <p>
                <strong>Server Answer Key (never sent to students):</strong>{' '}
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
              <div className="controls" style={{ justifyContent: 'space-between', marginBottom: 8 }}>
                <div>
                  <p className="eyebrow" style={{ marginBottom: 2 }}>BULK IMPORT &amp; JSON EXPORT</p>
                  <h3 style={{ margin: 0 }}>Upload CSV or JSON to Backend Question Bank</h3>
                </div>
                <button
                  type="button"
                  className="ghost"
                  onClick={handleDownloadSampleCsv}
                >
                  Download sample CSV
                </button>
              </div>
              <p style={{ fontSize: 13 }}>
                Drag &amp; drop a <code>.csv</code> (with columns{' '}
                <code>id,topic,stem,kind,expected,difficulty,co,hint1,hint2,hint3,hint4</code>) or{' '}
                <code>.json</code> file below—questions extract directly into{' '}
                <strong>Backend Question Bank</strong> as drafts ready to publish.
              </p>

              <div
                className={`file-dropzone ${dragActive ? 'is-drag-active' : ''}`}
                style={{ marginBottom: 14 }}
                onClick={() => {
                  if (!saving) fileInputRef.current?.click();
                }}
                onDragEnter={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setDragActive(true);
                }}
                onDragOver={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
                  setDragActive(true);
                }}
                onDragLeave={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
                    setDragActive(false);
                  }
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setDragActive(false);
                  const file = e.dataTransfer?.files?.[0];
                  if (file) {
                    void handleBulkFile(file);
                  } else {
                    setBulkStatus({
                      kind: 'danger',
                      text: 'No readable file detected in drop. Please drop a .csv or .json file from your computer or click Browse file.',
                    });
                  }
                }}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  className="sr-only file-dropzone-input"
                  aria-label="Upload CSV or JSON question file"
                  accept=".csv,.json,text/csv,application/json,application/vnd.ms-excel"
                  disabled={saving}
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    e.target.value = '';
                    if (file) void handleBulkFile(file);
                  }}
                />
                <strong>
                  {saving
                    ? 'Extracting & uploading questions...'
                    : dragActive
                      ? 'Drop your CSV or JSON file here'
                      : 'Drag & drop a .csv or .json file here'}
                </strong>
                <button
                  type="button"
                  className="secondary"
                  disabled={saving}
                  onClick={(e) => {
                    e.stopPropagation();
                    fileInputRef.current?.click();
                  }}
                >
                  Browse .csv / .json file
                </button>
                <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                  Uploaded questions appear immediately in Backend Question Bank below
                </span>
              </div>

              {bulkStatus && (
                <div
                  className={`notice ${bulkStatus.kind}`}
                  role={bulkStatus.kind === 'danger' ? 'alert' : 'status'}
                  style={{ marginBottom: 14 }}
                >
                  <p>{bulkStatus.text}</p>
                </div>
              )}

              <label className="field">
                Or paste CSV rows manually
                <textarea
                  rows={4}
                  className="mono"
                  placeholder="id,topic,stem,kind,expected,difficulty,co,hint1,hint2,hint3,hint4"
                  value={csvText}
                  onChange={(e) => setCsvText(e.target.value)}
                />
              </label>
              <div className="controls" style={{ margin: '10px 0 14px' }}>
                <button
                  type="button"
                  className="secondary"
                  disabled={saving}
                  onClick={handleCsvImport}
                >
                  Import CSV to Backend
                </button>
              </div>

              <label className="field">
                Seed JSON Export (read-only)
                <textarea
                  rows={5}
                  className="mono"
                  readOnly
                  value={serializeToBackendJson(questions.length ? questions : [previewQuestion])}
                />
              </label>
            </section>
          )}

          <section className="card" style={{ margin: 0 }}>
            <div className="controls" style={{ justifyContent: 'space-between', marginBottom: 10 }}>
              <p className="eyebrow" style={{ margin: 0 }}>
                BACKEND QUESTION BANK ({visibleQuestions.length} / {questions.length})
              </p>
              <button type="button" className="ghost" onClick={reloadQuestions} disabled={loading}>
                Refresh
              </button>
            </div>

            <div className="controls" style={{ marginBottom: 10 }}>
              <input
                type="search"
                aria-label="Search backend questions"
                placeholder="Search ID, topic, or stem..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                style={{ flex: 1 }}
              />
              <select
                aria-label="Filter bank by topic"
                value={filterTopic}
                onChange={(e) => setFilterTopic(e.target.value)}
              >
                <option value="ALL">All topics</option>
                {allTopics.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.id} ({questions.filter((q) => q.topic === t.id).length})
                  </option>
                ))}
              </select>
              <select
                aria-label="Filter by publication status"
                value={filterStatus}
                onChange={(e) =>
                  setFilterStatus(e.target.value as 'all' | 'draft' | 'published' | 'ai')
                }
              >
                <option value="all">All ({questions.length})</option>
                <option value="published">Published</option>
                <option value="draft">Drafts</option>
                <option value="ai">AI-generated flag</option>
              </select>
            </div>

            {loading ? (
              <p>Loading questions from backend...</p>
            ) : visibleQuestions.length === 0 ? (
              <p style={{ margin: 0 }}>
                No questions match this filter (or sign in with a faculty/admin account).
              </p>
            ) : (
              <div className="table-list" style={{ maxHeight: 420, overflowY: 'auto' }}>
                {visibleQuestions.map((q) => (
                  <div
                    key={q.id}
                    className="topic-item"
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 8,
                    }}
                  >
                    <button
                      type="button"
                      className="chapter-btn"
                      style={{ flex: 1, margin: 0 }}
                      onClick={() => handleLoadForEdit(q)}
                    >
                      <span
                        className={`badge ${
                          q.status === 'published' ? 'success' : 'neutral'
                        }`}
                      >
                        {q.status}
                      </span>
                      {q.ai_generated && <span className="badge warn">AI</span>}
                      <span className="mono">{q.id}</span>
                      <span>{q.stem.slice(0, 44)}...</span>
                    </button>
                    {q.status === 'draft' && (
                      <button
                        type="button"
                        className="secondary"
                        disabled={saving}
                        onClick={() => handleQuickPublish(q)}
                      >
                        {q.ai_generated ? 'Clear AI & Publish' : 'Publish'}
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="card" style={{ margin: 0 }}>
            <div className="controls" style={{ justifyContent: 'space-between', marginBottom: 8 }}>
              <div>
                <p className="eyebrow" style={{ margin: 0 }}>
                  SYLLABUS COVERAGE GAPS ({uncoveredTopics.length} UNCOVERED TOPICS)
                </p>
                <p style={{ margin: '4px 0 0', fontSize: 13 }}>
                  Topics with zero questions in the loaded bank. Download the CSV authoring
                  template or click any topic to pre-fill a compliant draft.
                </p>
              </div>
              {uncoveredTopics.length > 0 && (
                <button
                  type="button"
                  className="secondary"
                  onClick={handleDownloadUncoveredTemplate}
                >
                  Download CSV Template ({uncoveredTopics.length})
                </button>
              )}
            </div>
            {uncoveredTopics.length === 0 ? (
              <p style={{ margin: 0, fontSize: 13 }}>
                All 27 canonical syllabus topics currently have at least one question.
              </p>
            ) : (
              <div className="topic-meta" style={{ gap: 6, marginTop: 8 }}>
                {uncoveredTopics.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    className="secondary"
                    style={{ fontSize: 12, padding: '5px 9px' }}
                    onClick={() => {
                      setDraft({
                        ...makeBlankQuestion(),
                        id: `${t.id}-01`,
                        topic: t.id,
                        co: t.co,
                        status: 'draft',
                      });
                      setError(null);
                      setMessage(`Pre-filled draft template for ${t.id} (${t.title}).`);
                    }}
                  >
                    + Draft {t.id}
                  </button>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </FacultyRoleGate>
  );
}
