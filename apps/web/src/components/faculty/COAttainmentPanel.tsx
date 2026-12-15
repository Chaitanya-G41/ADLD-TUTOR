import { useState } from 'react';
import { downloadCoAttainmentCsv } from '../../services/insights';
import type { COAttainmentRecord, CourseOutcome } from '../../types/domain';

interface COAttainmentPanelProps {
  records: COAttainmentRecord[];
  unitFilter: number | 'ALL';
  sectionFilter?: string;
}

export function COAttainmentPanel({
  records,
  unitFilter,
  sectionFilter = 'ALL',
}: COAttainmentPanelProps) {
  const [threshold, setThreshold] = useState(60);
  const [selectedCO, setSelectedCO] = useState<CourseOutcome | null>(null);
  const [csvNote, setCsvNote] = useState<string | null>(null);

  const filtered = records.filter((rec) =>
    unitFilter === 'ALL' ? true : rec.unitNumbers.includes(unitFilter),
  );

  const computed = filtered.map((rec) => {
    const total = rec.studentScores.length;
    const meeting = rec.studentScores.filter((s) => s >= threshold).length;
    const below = total - meeting;
    const attainmentPct = total > 0 ? Math.round((meeting / total) * 100) : null;
    return { ...rec, total, meeting, below, attainmentPct };
  });

  const activeDetail = computed.find((c) => c.co === selectedCO) ?? null;

  return (
    <section className="card">
      <div className="controls" style={{ justifyContent: 'space-between', marginBottom: 12 }}>
        <div>
          <p className="eyebrow">COURSE OUTCOME ATTAINMENT (CO1–CO5)</p>
          <h2 style={{ margin: 0 }}>CO Attainment Dashboard</h2>
        </div>

        <div className="controls">
          <label className="field">
            Student threshold ({threshold}%)
            <input
              type="range"
              min={30}
              max={90}
              step={5}
              value={threshold}
              onChange={(e) => setThreshold(Number(e.target.value))}
            />
          </label>
          <button
            type="button"
            className="secondary"
            onClick={async () => {
              setCsvNote(null);
              const ok = await downloadCoAttainmentCsv(sectionFilter);
              if (!ok) {
                setCsvNote('CO attainment CSV export requires an active faculty/admin backend session.');
              }
            }}
          >
            Export CO CSV
          </button>
        </div>
      </div>

      {csvNote && (
        <div className="notice warn" role="status">
          <p>{csvNote}</p>
        </div>
      )}

      <div className="notice" role="note">
        <p>
          <strong>Calculation Method:</strong> Each published question (
          <code>apps/api/content.py</code>) and assignment maps to one CO (
          <code>CO1</code>–<code>CO5</code>). A student&apos;s CO score is their average
          normalized percentage across assessments in that CO. Class attainment is{' '}
          <code>(students scoring ≥ {threshold}% / total assessed students) × 100</code>.
        </p>
      </div>

      <div className="table-list">
        {computed.map((item) => (
          <div key={item.co} className="topic-item">
            <div className="controls" style={{ justifyContent: 'space-between' }}>
              <div className="topic-meta">
                <span className="badge">{item.co}</span>
                <span className="badge neutral">
                  Units: {item.unitNumbers.join(', ')}
                </span>
                <span className="badge neutral">
                  {item.questionCount} question{item.questionCount === 1 ? '' : 's'}
                </span>
              </div>
              <button
                type="button"
                className="ghost"
                onClick={() =>
                  setSelectedCO(selectedCO === item.co ? null : item.co)
                }
              >
                {selectedCO === item.co ? 'Hide CO details' : 'Inspect CO details'}
              </button>
            </div>

            <div className="co-bar-row">
              <div
                className="co-bar-track"
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={item.attainmentPct ?? 0}
                aria-label={`${item.co} attainment`}
              >
                <div
                  className="co-bar-fill"
                  style={{ width: `${item.attainmentPct ?? 0}%` }}
                />
              </div>
              <strong className="mono">
                {item.attainmentPct !== null ? `${item.attainmentPct}%` : 'No data'}
              </strong>
            </div>

            <div className="topic-meta" style={{ fontSize: 13 }}>
              <span className="badge success">Meeting ≥{threshold}%: {item.meeting}</span>
              <span className="badge warn">Below threshold: {item.below}</span>
              <span className="badge neutral">
                Avg score: {item.total > 0 ? `${item.averageScore}%` : '—'}
              </span>
            </div>
          </div>
        ))}
      </div>

      {activeDetail && (
        <div className="topic-item" style={{ marginTop: 14 }}>
          <h3>{activeDetail.co} Breakdown</h3>
          <p style={{ margin: '0 0 6px' }}>
            <strong>Contributing topics:</strong>{' '}
            {activeDetail.contributingTopics.length > 0
              ? activeDetail.contributingTopics.join(', ')
              : 'No topics assessed yet'}
          </p>
          <p style={{ margin: 0 }}>
            <strong>Assessed students:</strong> {activeDetail.total} ·{' '}
            <strong>Meeting threshold:</strong> {activeDetail.meeting} ·{' '}
            <strong>Below threshold:</strong> {activeDetail.below}
          </p>
        </div>
      )}
    </section>
  );
}
