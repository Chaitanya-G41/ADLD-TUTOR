import { useEffect, useState, type FormEvent } from 'react';
import {
  fetchAssignments,
  fetchAssignmentSubmissions,
  isAssignmentOverdue,
  saveAssignmentSubmission,
} from '../services/assignments';
import type {
  AssignmentItem,
  AssignmentSubmission,
  AuthSession,
} from '../types/domain';

export function StudentAssignmentsPage({ session }: { session: AuthSession | null }) {
  const [items, setItems] = useState<AssignmentItem[]>([]);
  const [submissions, setSubmissions] = useState<AssignmentSubmission[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [answerText, setAnswerText] = useState('');
  const [attachmentName, setAttachmentName] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([fetchAssignments(), fetchAssignmentSubmissions()]).then(
      ([assignRes, subRes]) => {
        const visible = assignRes.items.filter(
          (a) => a.status === 'published' || a.status === 'closed',
        );
        setItems(visible);
        if (visible.length > 0) setActiveId(visible[0].id);
        if (assignRes.error) setLoadError(assignRes.error);
        setSubmissions(subRes.submissions);
        setLoading(false);
      },
    );
  }, []);

  const selected = items.find((i) => i.id === activeId) ?? null;
  const mySubmission = selected
    ? submissions.find((s) => s.assignmentId === selected.id) ?? null
    : null;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!selected || !answerText.trim()) return;
    setNotice(null);
    const res = await saveAssignmentSubmission(
      {
        id: mySubmission?.id ?? `sub-${Date.now()}`,
        assignmentId: selected.id,
        studentEmail: session?.email ?? '',
        studentName: session?.name ?? '',
        answerText: answerText.trim(),
        attachmentName: attachmentName.trim(),
        submittedAt: new Date().toISOString(),
        status: 'submitted',
        marks: null,
        feedback: '',
      },
      submissions,
    );
    if (!res.ok) {
      setLoadError(res.error ?? 'Failed to submit assignment to backend.');
      return;
    }
    setSubmissions(res.submissions);
    setNotice(`Submitted "${selected.title}" to backend.`);
  }

  return (
    <>
      <p className="eyebrow">COURSEWORK · ASSIGNMENTS</p>
      <h1>Assignments</h1>
      <p>View published assignments, deadlines, submit responses, and check released marks.</p>

      {loadError && (
        <div className="notice warn" role="status">
          <p>{loadError}</p>
        </div>
      )}

      {loading ? (
        <section className="card">
          <p style={{ margin: 0 }}>Loading assignments from backend...</p>
        </section>
      ) : items.length === 0 ? (
        <section className="card">
          <h2>No published assignments yet</h2>
          <p style={{ margin: 0 }}>
            Assignments published by faculty in the Faculty Portal appear here.
          </p>
        </section>
      ) : (
        <div className="split-grid">
          <section className="card" style={{ margin: 0 }}>
            <p className="eyebrow">PUBLISHED ({items.length})</p>
            <div className="table-list">
              {items.map((item) => {
                const sub = submissions.find((s) => s.assignmentId === item.id);
                const overdue = isAssignmentOverdue(item);
                return (
                  <button
                    key={item.id}
                    type="button"
                    className={`chapter-btn ${activeId === item.id ? 'active' : ''}`}
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'flex-start',
                    }}
                    onClick={() => {
                      setActiveId(item.id);
                      setNotice(null);
                      setAnswerText(sub?.answerText ?? '');
                      setAttachmentName(sub?.attachmentName ?? '');
                    }}
                  >
                    <div className="topic-meta">
                      <span className="badge neutral">{item.co}</span>
                      {overdue && <span className="badge warn">Overdue</span>}
                      {item.status === 'closed' && (
                        <span className="badge neutral">Closed</span>
                      )}
                      {sub && (
                        <span className="badge success">{sub.status}</span>
                      )}
                    </div>
                    <strong>{item.title}</strong>
                    <small>
                      Due {item.deadline} · {item.maxMarks} marks
                    </small>
                  </button>
                );
              })}
            </div>
          </section>

          {selected && (
            <section className="card" style={{ margin: 0 }}>
              <div className="topic-meta">
                <span className="badge">{selected.topicId}</span>
                <span className="badge neutral">{selected.co}</span>
                <span className="badge neutral">{selected.maxMarks} marks</span>
                {isAssignmentOverdue(selected) && (
                  <span className="badge warn">Overdue</span>
                )}
              </div>
              <h2 style={{ marginTop: 10 }}>{selected.title}</h2>
              <p>{selected.description || 'No additional instructions.'}</p>

              {selected.resourceNotes && (
                <div className="notice">
                  <p>
                    <strong>Resources:</strong> {selected.resourceNotes}
                  </p>
                </div>
              )}

              {mySubmission?.status === 'graded' && (
                <div className="notice success">
                  <p>
                    <strong>Marks Released:</strong> {mySubmission.marks} /{' '}
                    {selected.maxMarks} — {mySubmission.feedback}
                  </p>
                </div>
              )}

              <form onSubmit={handleSubmit} className="table-list">
                <label className="field">
                  Your Submission / Answer Summary
                  <textarea
                    rows={4}
                    required
                    disabled={selected.status === 'closed'}
                    placeholder="Enter derivation, simulator trace, or response link..."
                    value={answerText}
                    onChange={(e) => setAnswerText(e.target.value)}
                  />
                </label>
                <label className="field">
                  Attachment filename or URL (optional)
                  <input
                    type="text"
                    disabled={selected.status === 'closed'}
                    placeholder="e.g. booth-report.pdf or repo link"
                    value={attachmentName}
                    onChange={(e) => setAttachmentName(e.target.value)}
                  />
                </label>

                {notice && (
                  <div className="notice success" role="status">
                    <p>{notice}</p>
                  </div>
                )}

                <button type="submit" disabled={selected.status === 'closed'}>
                  {mySubmission ? 'Update submission' : 'Submit assignment'}
                </button>
              </form>
            </section>
          )}
        </div>
      )}
    </>
  );
}
