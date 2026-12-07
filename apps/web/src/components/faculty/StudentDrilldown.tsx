import { useState } from 'react';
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
  const selected =
    visible.find((s) => s.userId === selectedId) ?? visible[0] ?? null;

  return (
    <section className="card">
      <p className="eyebrow">NAMED STUDENT DRILL-DOWN</p>
      <h2>Individual Student Performance</h2>
      <p>
        Anonymous Doubt Hub posts are strictly excluded from named student records in
        compliance with DPDP privacy rules.
      </p>

      {visible.length === 0 ? (
        <div className="notice" role="status">
          <p>
            No student performance records available for this section yet. Student records
            populate when backend analytics endpoints are connected (or demo preview is
            loaded).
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
