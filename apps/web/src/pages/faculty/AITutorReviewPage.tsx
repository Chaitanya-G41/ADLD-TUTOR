import { useEffect, useState } from 'react';
import { FacultyRoleGate } from '../../components/faculty/FacultyRoleGate';
import { fetchAITutorReviews, saveAITutorReview } from '../../services/pilot';
import type {
  AITutorReviewItem,
  AITutorReviewStatus,
  AuthSession,
} from '../../types/domain';

const STATUSES: AITutorReviewStatus[] = [
  'Pending',
  'Approved',
  'Needs Improvement',
  'Incorrect',
];

export function AITutorReviewPage({ session }: { session: AuthSession | null }) {
  const [items, setItems] = useState<AITutorReviewItem[]>([]);
  const [fromBackend, setFromBackend] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    fetchAITutorReviews().then((res) => {
      setItems(res.items);
      setFromBackend(res.fromBackend);
      if (res.error) setLoadError(res.error);
      if (res.items.length > 0) setSelectedId(res.items[0].responseId);
    });
  }, []);

  const selected = items.find((i) => i.responseId === selectedId) ?? null;

  const reviewed = items.filter((i) => i.status !== 'Pending');
  const accuracyScores = reviewed
    .map((i) => i.accuracyRating)
    .filter((v): v is number => v !== null);
  const relevanceScores = reviewed
    .map((i) => i.relevanceRating)
    .filter((v): v is number => v !== null);
  const citationChecks = reviewed
    .map((i) => i.citationCorrect)
    .filter((v): v is boolean => v !== null);

  const accuracyPct =
    accuracyScores.length > 0
      ? Math.round(
          (accuracyScores.reduce((a, b) => a + b, 0) /
            (accuracyScores.length * 5)) *
            100,
        )
      : null;
  const relevancePct =
    relevanceScores.length > 0
      ? Math.round(
          (relevanceScores.reduce((a, b) => a + b, 0) /
            (relevanceScores.length * 5)) *
            100,
        )
      : null;
  const citationPct =
    citationChecks.length > 0
      ? Math.round(
          (citationChecks.filter(Boolean).length / citationChecks.length) * 100,
        )
      : null;

  const needsImprovementCount = items.filter(
    (i) => i.status === 'Needs Improvement' || i.status === 'Incorrect',
  ).length;

  const failureCounts = items.reduce<Record<string, number>>((acc, item) => {
    const cat = item.failureCategory.trim();
    if (cat) acc[cat] = (acc[cat] ?? 0) + 1;
    return acc;
  }, {});

  async function updateSelected(patch: Partial<AITutorReviewItem>) {
    if (!selected) return;
    const updated: AITutorReviewItem = {
      ...selected,
      ...patch,
      reviewerEmail: session?.email ?? selected.reviewerEmail,
    };
    const res = await saveAITutorReview(updated, items);
    if (!res.ok) {
      setNotice(res.error ?? 'Failed to save review to backend.');
      return;
    }
    setItems(res.items);
    setNotice(`Saved review for ${updated.responseId} (${updated.status}).`);
  }

  function handleExportCsv() {
    if (items.length === 0) return;
    const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const header = [
      'responseId',
      'topicId',
      'status',
      'accuracyRating',
      'relevanceRating',
      'safetyRating',
      'citationCorrect',
      'failureCategory',
      'reviewerEmail',
    ].join(',');
    const rows = items.map((r) =>
      [
        r.responseId,
        r.topicId,
        r.status,
        r.accuracyRating,
        r.relevanceRating,
        r.safetyRating,
        r.citationCorrect,
        r.failureCategory,
        r.reviewerEmail,
      ]
        .map(esc)
        .join(','),
    );
    const blob = new Blob([[header, ...rows].join('\n') + '\n'], {
      type: 'text/csv;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'cs234ai-ai-tutor-review-audit.csv';
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <FacultyRoleGate session={session}>
      <div className="controls" style={{ justifyContent: 'space-between' }}>
        <div className="topic-meta">
          <span className="role-chip">Faculty Portal</span>
          <span className={`badge ${fromBackend ? 'success' : 'warn'}`}>
            {fromBackend
              ? 'Backend /api/faculty/ai-review'
              : 'Backend /api/faculty/ai-review unavailable'}
          </span>
        </div>
        <button
          type="button"
          className="secondary"
          disabled={items.length === 0}
          onClick={handleExportCsv}
        >
          Export Review CSV ({items.length})
        </button>
      </div>
      <h1 style={{ marginTop: 10 }}>AI Tutor Faculty Review (100-Response Sample)</h1>
      <p>
        Audit actual stored AI Tutor responses for accuracy, syllabus relevance, citation
        correctness, and safety before full rollout. No synthetic responses are generated
        here.
      </p>

      {loadError && (
        <div className="notice warn" role="status">
          <p>{loadError}</p>
        </div>
      )}

      {notice && (
        <div className="notice warn" role="status">
          <p>{notice}</p>
        </div>
      )}

      <section className="card">
        <p className="eyebrow">AGGREGATE REVIEW METRICS</p>
        <div className="kpi-grid">
          <div className="kpi-box">
            <small>Stored Responses</small>
            <strong>{items.length} / 100</strong>
          </div>
          <div className="kpi-box">
            <small>Reviewed</small>
            <strong>{reviewed.length}</strong>
          </div>
          <div className="kpi-box">
            <small>Accuracy</small>
            <strong>{accuracyPct !== null ? `${accuracyPct}%` : '—'}</strong>
          </div>
          <div className="kpi-box">
            <small>Citation Correctness</small>
            <strong>{citationPct !== null ? `${citationPct}%` : '—'}</strong>
          </div>
          <div className="kpi-box">
            <small>Relevance</small>
            <strong>{relevancePct !== null ? `${relevancePct}%` : '—'}</strong>
          </div>
          <div className="kpi-box">
            <small>Needs Improvement / Incorrect</small>
            <strong>{needsImprovementCount}</strong>
          </div>
        </div>

        {Object.keys(failureCounts).length > 0 && (
          <div className="topic-meta" style={{ marginTop: 12 }}>
            <strong>Common failure categories:</strong>
            {Object.entries(failureCounts).map(([cat, count]) => (
              <span key={cat} className="badge warn">
                {cat}: {count}
              </span>
            ))}
          </div>
        )}
      </section>

      {items.length === 0 ? (
        <section className="card">
          <h2>No stored AI Tutor responses to review yet</h2>
          <p style={{ margin: 0 }}>
            Once Chaitanya&apos;s AI Tutor backend (<code>/api/tutor/ask</code>) logs real
            student queries and responses, they will load from{' '}
            <code>GET /api/faculty/ai-review</code> for faculty auditing.
          </p>
        </section>
      ) : (
        <div className="split-grid">
          <section className="card" style={{ margin: 0 }}>
            <p className="eyebrow">STORED RESPONSES ({items.length})</p>
            <div className="table-list">
              {items.map((item) => (
                <button
                  key={item.responseId}
                  type="button"
                  className={`chapter-btn ${
                    selectedId === item.responseId ? 'active' : ''
                  }`}
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'flex-start',
                  }}
                  onClick={() => setSelectedId(item.responseId)}
                >
                  <div className="topic-meta">
                    <span className="badge">{item.status}</span>
                    <span className="badge neutral">{item.topicId}</span>
                  </div>
                  <strong>{item.studentPrompt.slice(0, 72)}</strong>
                  <small className="mono">{item.responseId}</small>
                </button>
              ))}
            </div>
          </section>

          {selected && (
            <section className="card" style={{ margin: 0 }}>
              <p className="eyebrow">AUDIT RESPONSE · {selected.responseId}</p>
              <p>
                <strong>Context:</strong> {selected.contextSummary}
              </p>
              <p>
                <strong>Student Prompt:</strong> {selected.studentPrompt}
              </p>
              <div className="topic-item" style={{ marginBottom: 14 }}>
                <strong>AI Tutor Response</strong>
                <p style={{ margin: '6px 0 0', whiteSpace: 'pre-wrap' }}>
                  {selected.aiResponse}
                </p>
              </div>

              <div className="controls">
                <label className="field">
                  Accuracy (1–5)
                  <input
                    type="number"
                    min={1}
                    max={5}
                    value={selected.accuracyRating ?? ''}
                    onChange={(e) =>
                      updateSelected({
                        accuracyRating: e.target.value ? Number(e.target.value) : null,
                      })
                    }
                  />
                </label>

                <label className="field">
                  Relevance (1–5)
                  <input
                    type="number"
                    min={1}
                    max={5}
                    value={selected.relevanceRating ?? ''}
                    onChange={(e) =>
                      updateSelected({
                        relevanceRating: e.target.value ? Number(e.target.value) : null,
                      })
                    }
                  />
                </label>

                <label className="field">
                  Safety (1–5)
                  <input
                    type="number"
                    min={1}
                    max={5}
                    value={selected.safetyRating ?? ''}
                    onChange={(e) =>
                      updateSelected({
                        safetyRating: e.target.value ? Number(e.target.value) : null,
                      })
                    }
                  />
                </label>

                <label className="field">
                  Citations Correct?
                  <select
                    value={
                      selected.citationCorrect === null
                        ? ''
                        : selected.citationCorrect
                          ? 'yes'
                          : 'no'
                    }
                    onChange={(e) =>
                      updateSelected({
                        citationCorrect:
                          e.target.value === ''
                            ? null
                            : e.target.value === 'yes',
                      })
                    }
                  >
                    <option value="">Unchecked</option>
                    <option value="yes">Yes</option>
                    <option value="no">No</option>
                  </select>
                </label>
              </div>

              <div className="controls" style={{ marginTop: 10 }}>
                <label className="field" style={{ flex: 1 }}>
                  Failure Category (if applicable)
                  <input
                    type="text"
                    placeholder="e.g. Wrong sign bit, Missing citation, Off-syllabus"
                    value={selected.failureCategory}
                    onChange={(e) =>
                      updateSelected({ failureCategory: e.target.value })
                    }
                  />
                </label>

                <label className="field">
                  Review Status
                  <select
                    value={selected.status}
                    onChange={(e) =>
                      updateSelected({
                        status: e.target.value as AITutorReviewStatus,
                      })
                    }
                  >
                    {STATUSES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <label className="field" style={{ marginTop: 10 }}>
                Faculty Reviewer Comments
                <textarea
                  rows={3}
                  value={selected.comments}
                  onChange={(e) => updateSelected({ comments: e.target.value })}
                />
              </label>

              {notice && (
                <div className="notice success" role="status" style={{ marginTop: 12 }}>
                  <p>{notice}</p>
                </div>
              )}
            </section>
          )}
        </div>
      )}
    </FacultyRoleGate>
  );
}
