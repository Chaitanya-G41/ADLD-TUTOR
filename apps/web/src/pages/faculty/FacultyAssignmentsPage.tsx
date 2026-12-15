import { useEffect, useState, type FormEvent } from 'react';
import { FacultyRoleGate } from '../../components/faculty/FacultyRoleGate';
import { allTopics, units } from '../../content';
import {
  deleteAssignment,
  fetchAssignments,
  fetchAssignmentSubmissions,
  isAssignmentOverdue,
  saveAssignment,
  saveAssignmentSubmission,
} from '../../services/assignments';
import type {
  AssignmentItem,
  AssignmentStatus,
  AssignmentSubmission,
  AuthSession,
  CourseOutcome,
} from '../../types/domain';

function makeBlankAssignment(): AssignmentItem {
  const today = new Date().toISOString().slice(0, 10);
  return {
    id: `asg-${Date.now()}`,
    title: '',
    description: '',
    unit: 1,
    topicId: allTopics[0]?.id ?? 'U1-SIGNED',
    co: 'CO1',
    difficulty: 2,
    questionIds: [],
    resourceNotes: '',
    maxMarks: 20,
    startDate: today,
    deadline: '',
    status: 'draft',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
}

export function FacultyAssignmentsPage({ session }: { session: AuthSession | null }) {
  const [items, setItems] = useState<AssignmentItem[]>([]);
  const [submissions, setSubmissions] = useState<AssignmentSubmission[]>([]);
  const [fromBackend, setFromBackend] = useState(false);
  const [draft, setDraft] = useState<AssignmentItem>(() => makeBlankAssignment());
  const [questionIdsText, setQuestionIdsText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    fetchAssignments().then((res) => {
      setItems(res.items);
      setFromBackend(res.fromBackend);
      if (res.error) setError(res.error);
    });
    fetchAssignmentSubmissions().then((res) => {
      setSubmissions(res.submissions);
    });
  }, []);

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setMessage(null);
    if (!draft.title.trim()) {
      setError('Assignment title is required.');
      return;
    }
    if (!draft.deadline) {
      setError('Submission deadline is required.');
      return;
    }
    if (draft.maxMarks <= 0) {
      setError('Maximum marks must be positive.');
      return;
    }

    const normalized: AssignmentItem = {
      ...draft,
      title: draft.title.trim(),
      description: draft.description.trim(),
      questionIds: questionIdsText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      updatedAt: new Date().toISOString(),
    };

    const res = await saveAssignment(normalized, items);
    if (!res.ok) {
      setError(res.error ?? 'Failed to save assignment to backend.');
      return;
    }
    setItems(res.items);
    setMessage(`Saved assignment "${normalized.title}" (${normalized.status}).`);
    setDraft(makeBlankAssignment());
    setQuestionIdsText('');
  }

  function handleEdit(item: AssignmentItem) {
    setDraft(item);
    setQuestionIdsText(item.questionIds.join(', '));
    setError(null);
    setMessage(null);
  }

  async function handleDelete(item: AssignmentItem) {
    if (!window.confirm(`Delete assignment "${item.title}"?`)) return;
    setError(null);
    const res = await deleteAssignment(item.id, items);
    if (!res.ok) {
      setError(res.error ?? 'Failed to delete assignment on backend.');
      return;
    }
    setItems(res.items);
  }

  async function handleGradeSubmission(
    sub: AssignmentSubmission,
    marks: number,
    feedback: string,
  ) {
    setError(null);
    const res = await saveAssignmentSubmission(
      {
        ...sub,
        marks,
        feedback,
        status: 'graded',
      },
      submissions,
    );
    if (!res.ok) {
      setError(res.error ?? 'Failed to save grade to backend.');
      return;
    }
    setSubmissions(res.submissions);
  }

  const unitTopics = units.find((u) => u.unit === draft.unit)?.topics ?? allTopics;

  return (
    <FacultyRoleGate session={session}>
      <div className="controls" style={{ justifyContent: 'space-between' }}>
        <div>
          <div className="topic-meta">
            <span className="role-chip">Faculty Portal</span>
            <span className={`badge ${fromBackend ? 'success' : 'warn'}`}>
              {fromBackend ? 'Backend /api/assignments' : 'Backend /api/assignments unavailable'}
            </span>
          </div>
          <h1 style={{ marginTop: 10 }}>Assignments Manager</h1>
          <p>
            Create CO-mapped assignments, set deadlines, publish to students, and grade
            submissions.
          </p>
        </div>
      </div>

      <div className="split-grid">
        <section className="card" style={{ margin: 0 }}>
          <p className="eyebrow">ASSIGNMENT BUILDER</p>
          <h2>Create or Edit Assignment</h2>

          <form onSubmit={handleSave} className="table-list">
            <label className="field">
              Assignment Title
              <input
                type="text"
                required
                placeholder="e.g. Unit I Booth & IEEE 754 Problem Set"
                value={draft.title}
                onChange={(e) => setDraft({ ...draft, title: e.target.value })}
              />
            </label>

            <label className="field">
              Description &amp; Instructions
              <textarea
                rows={3}
                placeholder="Instructions, allowed tools, or submission format..."
                value={draft.description}
                onChange={(e) => setDraft({ ...draft, description: e.target.value })}
              />
            </label>

            <div className="controls">
              <label className="field" style={{ flex: 1 }}>
                Unit
                <select
                  value={draft.unit}
                  onChange={(e) => {
                    const u = Number(e.target.value);
                    const first = units.find((x) => x.unit === u)?.topics[0]?.id ?? draft.topicId;
                    setDraft({ ...draft, unit: u, topicId: first });
                  }}
                >
                  {units.map((u) => (
                    <option key={u.unit} value={u.unit}>
                      Unit {u.unit}: {u.title}
                    </option>
                  ))}
                </select>
              </label>

              <label className="field" style={{ flex: 1 }}>
                Topic
                <select
                  value={draft.topicId}
                  onChange={(e) => setDraft({ ...draft, topicId: e.target.value })}
                >
                  {unitTopics.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.id} — {t.title}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="controls">
              <label className="field">
                CO Mapping
                <select
                  value={draft.co}
                  onChange={(e) =>
                    setDraft({ ...draft, co: e.target.value as CourseOutcome })
                  }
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
                    setDraft({
                      ...draft,
                      difficulty: Number(e.target.value) as 1 | 2 | 3,
                    })
                  }
                >
                  <option value={1}>1 (Basic)</option>
                  <option value={2}>2 (Intermediate)</option>
                  <option value={3}>3 (Advanced)</option>
                </select>
              </label>

              <label className="field">
                Max Marks
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={draft.maxMarks}
                  onChange={(e) =>
                    setDraft({ ...draft, maxMarks: Number(e.target.value) })
                  }
                />
              </label>
            </div>

            <div className="controls">
              <label className="field">
                Start Date
                <input
                  type="date"
                  value={draft.startDate}
                  onChange={(e) => setDraft({ ...draft, startDate: e.target.value })}
                />
              </label>
              <label className="field">
                Deadline
                <input
                  type="date"
                  required
                  value={draft.deadline}
                  onChange={(e) => setDraft({ ...draft, deadline: e.target.value })}
                />
              </label>
              <label className="field">
                Status
                <select
                  value={draft.status}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      status: e.target.value as AssignmentStatus,
                    })
                  }
                >
                  <option value="draft">Draft</option>
                  <option value="published">Published</option>
                  <option value="closed">Closed</option>
                  <option value="archived">Archived</option>
                </select>
              </label>
            </div>

            <label className="field">
              Linked Question IDs (comma-separated, optional)
              <input
                type="text"
                className="mono"
                placeholder="e.g. U1-BOOTH-001, U1-IEEE754-002"
                value={questionIdsText}
                onChange={(e) => setQuestionIdsText(e.target.value)}
              />
            </label>

            <label className="field">
              Attached Resource Links / Notes
              <textarea
                rows={2}
                placeholder="Givone reading section, lab manual reference, or PDF note..."
                value={draft.resourceNotes}
                onChange={(e) => setDraft({ ...draft, resourceNotes: e.target.value })}
              />
            </label>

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
              <button type="submit">Save assignment</button>
              <button
                type="button"
                className="secondary"
                onClick={() => {
                  setDraft(makeBlankAssignment());
                  setQuestionIdsText('');
                }}
              >
                Reset form
              </button>
            </div>
          </form>
        </section>

        <div className="table-list">
          <section className="card" style={{ margin: 0 }}>
            <p className="eyebrow">ASSIGNMENTS ({items.length})</p>
            {items.length === 0 ? (
              <p style={{ margin: 0 }}>No assignments created yet.</p>
            ) : (
              <div className="table-list">
                {items.map((item) => {
                  const overdue = isAssignmentOverdue(item);
                  return (
                    <div key={item.id} className="topic-item">
                      <div className="controls" style={{ justifyContent: 'space-between' }}>
                        <div className="topic-meta">
                          <span
                            className={`badge ${
                              item.status === 'published'
                                ? 'success'
                                : item.status === 'archived'
                                  ? 'neutral'
                                  : 'warn'
                            }`}
                          >
                            {item.status}
                          </span>
                          {overdue && <span className="badge warn">Overdue</span>}
                          <span className="badge neutral">{item.co}</span>
                          <span className="badge neutral">{item.maxMarks} marks</span>
                        </div>
                        <small>Due: {item.deadline}</small>
                      </div>

                      <strong style={{ marginTop: 6 }}>{item.title}</strong>
                      <div className="controls" style={{ marginTop: 8 }}>
                        <button
                          type="button"
                          className="secondary"
                          onClick={() => handleEdit(item)}
                        >
                          Edit
                        </button>
                        {item.status !== 'archived' && (
                          <button
                            type="button"
                            className="secondary"
                            onClick={async () => {
                              setError(null);
                              const res = await saveAssignment(
                                { ...item, status: 'archived' },
                                items,
                              );
                              if (!res.ok) {
                                setError(res.error ?? 'Failed to archive assignment.');
                                return;
                              }
                              setItems(res.items);
                            }}
                          >
                            Archive
                          </button>
                        )}
                        <button
                          type="button"
                          className="ghost"
                          onClick={() => handleDelete(item)}
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          <section className="card" style={{ margin: 0 }}>
            <p className="eyebrow">STUDENT SUBMISSIONS ({submissions.length})</p>
            {submissions.length === 0 ? (
              <p style={{ margin: 0 }}>No student submissions received yet.</p>
            ) : (
              <div className="table-list">
                {submissions.map((sub) => (
                  <div key={sub.id} className="topic-item">
                    <div className="controls" style={{ justifyContent: 'space-between' }}>
                      <strong>
                        {sub.studentName} ({sub.studentEmail})
                      </strong>
                      <span className={`badge ${sub.status === 'graded' ? 'success' : 'warn'}`}>
                        {sub.status}
                      </span>
                    </div>
                    <p style={{ margin: '6px 0' }}>{sub.answerText}</p>
                    {sub.attachmentName && (
                      <small>Attachment: {sub.attachmentName}</small>
                    )}
                    <div className="controls" style={{ marginTop: 8 }}>
                      <button
                        type="button"
                        className="secondary"
                        onClick={() => {
                          const scoreStr = window.prompt('Enter marks:', String(sub.marks ?? 18));
                          if (scoreStr === null) return;
                          const feedback =
                            window.prompt('Enter feedback:', sub.feedback || 'Well structured.') ?? '';
                          handleGradeSubmission(sub, Number(scoreStr) || 0, feedback);
                        }}
                      >
                        {sub.status === 'graded'
                          ? `Update Grade (${sub.marks})`
                          : 'Grade submission'}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </FacultyRoleGate>
  );
}
