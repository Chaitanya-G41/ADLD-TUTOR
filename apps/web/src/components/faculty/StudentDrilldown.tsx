import { useState, type FormEvent } from 'react';
import {
  fetchStudentDrilldown,
  type StudentDrilldownApiResult,
} from '../../services/insights';
import type { StudentPerformanceDetail } from '../../types/domain';

interface StudentDrilldownProps {
  students: StudentPerformanceDetail[];
  sectionFilter: string;
}

export function StudentDrilldown({
  students,
  sectionFilter,
}: StudentDrilldownProps) {
  const visible = students.filter((s) =>
    sectionFilter === 'ALL' ? true : s.section === sectionFilter,
  );
  const [selectedId, setSelectedId] = useState<string>(visible[0]?.userId ?? '');
  const [lookupId, setLookupId] = useState('');
  const [lookupResult, setLookupResult] = useState<StudentDrilldownApiResult | null>(
    null,
  );
  const [lookupLoading, setLookupLoading] = useState(false);

  const selected =
    visible.find((s) => s.userId === selectedId) ?? visible[0] ?? null;

  async function handleLookup(e: FormEvent) {
    e.preventDefault();
    setLookupLoading(true);
    const res = await fetchStudentDrilldown(lookupId);
    setLookupResult(res);
    setLookupLoading(false);
  }

  return (
    <section className="card">
      <p className="eyebrow">NAMED STUDENT DRILL-DOWN</p>
      <h2>Individual Student Performance</h2>
      <p>
        Anonymous Doubt Hub posts are strictly excluded from named student records in
        compliance with DPDP privacy rules.
      </p>

      <form onSubmit={handleLookup} className="controls" style={{ marginBottom: 14 }}>
        <label className="field" style={{ flex: 1 }}>
          Lookup student by user ID (live backend drill-down)
          <input
            type="text"
            placeholder="e.g. stu-123"
            value={lookupId}
            onChange={(e) => setLookupId(e.target.value)}
          />
        </label>
        <button type="submit" className="secondary" disabled={lookupLoading || !lookupId.trim()}>
          {lookupLoading ? 'Loading...' : 'Fetch student record'}
        </button>
      </form>

      {lookupResult && !lookupResult.ok && (
        <div className="notice warn" role="status">
          <p>{lookupResult.error}</p>
        </div>
      )}

      {lookupResult?.ok && lookupResult.student && (
        <div className="topic-item" style={{ marginBottom: 14 }}>
          <div className="controls" style={{ justifyContent: 'space-between' }}>
            <div>
              <strong>{lookupResult.student.name}</strong> ·{' '}
              <code>{lookupResult.student.email}</code>
            </div>
            <span className="badge success">
              Section {lookupResult.student.section ?? 'Unassigned'} ·{' '}
              {lookupResult.attempts_count ?? 0} attempts
            </span>
          </div>
          {lookupResult.mastery && Object.keys(lookupResult.mastery).length > 0 && (
            <div className="mastery-grid" style={{ marginTop: 10 }}>
              {Object.entries(lookupResult.mastery).map(([topicId, pct]) => (
                <div key={topicId} className="topic-item" style={{ padding: 8 }}>
                  <span className="mono">{topicId}</span>
                  <strong>{pct}%</strong>
                </div>
              ))}
            </div>
          )}
          {lookupResult.named_threads && lookupResult.named_threads.length > 0 && (
            <div style={{ marginTop: 10 }}>
              <strong>Named Doubt Hub threads ({lookupResult.named_threads.length})</strong>
              <ul>
                {lookupResult.named_threads.map((t) => (
                  <li key={t.id}>
                    <span className="mono">{t.topic}</span> — {t.title} ({t.state})
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {visible.length === 0 ? (
        <div className="notice" role="status">
          <p>
            No student performance records available for this section yet. Real student
            records populate once backend analytics endpoints return data.
          </p>
        </div>
      ) : (
        <div className="table-list">
          <label className="field" style={{ maxWidth: 420 }}>
            Select student
            <select
              value={selected?.userId ?? ''}
              onChange={(e) => setSelectedId(e.target.value)}
            >
              {visible.map((stu) => (
                <option key={stu.userId} value={stu.userId}>
                  {stu.name} ({stu.section}) — {stu.email}
                </option>
              ))}
            </select>
          </label>

          {selected && (
            <div className="topic-item">
              <div className="controls" style={{ justifyContent: 'space-between' }}>
                <div>
                  <strong>{selected.name}</strong> · <code>{selected.email}</code>
                </div>
                <span className="badge neutral">Dept/Sec: {selected.section}</span>
              </div>

              <div className="kpi-grid" style={{ marginTop: 12 }}>
                <div className="kpi-box">
                  <small>Attempted</small>
                  <strong>{selected.questionsAttempted}</strong>
                </div>
                <div className="kpi-box">
                  <small>Correct / Wrong</small>
                  <strong>
                    {selected.correctAttempts} / {selected.incorrectAttempts}
                  </strong>
                </div>
                <div className="kpi-box">
                  <small>Hints used</small>
                  <strong>{selected.hintUsageCount}</strong>
                </div>
                <div className="kpi-box">
                  <small>Pre-Lab / Notebook</small>
                  <strong>
                    {selected.preLabCompleted} / {selected.labNotebookCompleted}
                  </strong>
                </div>
              </div>

              <p style={{ margin: '12px 0 6px' }}>
                <strong>Repeated misconceptions:</strong>{' '}
                {selected.repeatedMisconceptionIds.length > 0
                  ? selected.repeatedMisconceptionIds.join(', ')
                  : 'None'}
              </p>

              <p style={{ margin: '0 0 8px' }}>
                <strong>Last practice activity:</strong>{' '}
                {selected.lastPracticeAt
                  ? new Date(selected.lastPracticeAt).toLocaleString()
                  : 'No activity'}
              </p>

              <strong>Topic-wise mastery</strong>
              <div className="mastery-grid">
                {Object.entries(selected.topicMastery).map(([topicId, pct]) => (
                  <div key={topicId} className="topic-item" style={{ padding: 10 }}>
                    <span className="mono">{topicId}</span>
                    <strong>{pct}%</strong>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
