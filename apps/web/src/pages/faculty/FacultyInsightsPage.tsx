import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { COAttainmentPanel } from '../../components/faculty/COAttainmentPanel';
import { FacultyRoleGate } from '../../components/faculty/FacultyRoleGate';
import { MisconceptionHeatmap } from '../../components/faculty/MisconceptionHeatmap';
import { StudentDrilldown } from '../../components/faculty/StudentDrilldown';
import { allTopics, units } from '../../content';
import {
  createEmptyInsightsData,
  fetchFacultyInsights,
} from '../../services/insights';
import type {
  AssessmentTypeFilter,
  AuthSession,
  FacultyInsightsData,
  InsightsFilters,
} from '../../types/domain';

const INITIAL_FILTERS: InsightsFilters = {
  unit: 'ALL',
  topicId: 'ALL',
  section: 'ALL',
  dateFrom: '',
  dateTo: '',
  assessmentType: 'ALL',
};

export function FacultyInsightsPage({ session }: { session: AuthSession | null }) {
  const [filters, setFilters] = useState<InsightsFilters>(INITIAL_FILTERS);
  const [data, setData] = useState<FacultyInsightsData>(() => createEmptyInsightsData());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  async function load(activeFilters: InsightsFilters) {
    setLoading(true);
    setError(null);
    const res = await fetchFacultyInsights(activeFilters);
    setData(res.data);
    setError(res.error);
    setLoading(false);
  }

  useEffect(() => {
    void load(filters);
  }, [
    filters.unit,
    filters.topicId,
    filters.section,
    filters.dateFrom,
    filters.dateTo,
    filters.assessmentType,
  ]);

  const topMisconception = [...data.heatmapCells].sort(
    (a, b) => b.percentage - a.percentage,
  )[0];

  const sectionOptions = Array.from(
    new Set([
      'CSE',
      'CD',
      'CY',
      'AIML',
      ...data.students.map((s) => s.section).filter(Boolean),
    ]),
  );

  return (
    <FacultyRoleGate session={session}>
      <div className="controls" style={{ justifyContent: 'space-between' }}>
        <div>
          <div className="topic-meta">
            <span className="role-chip">Faculty Portal</span>
            <span className={`badge ${data.source === 'api' ? 'success' : 'warn'}`}>
              {loading
                ? 'Loading Analytics...'
                : data.source === 'api'
                  ? 'Live API Data'
                  : 'Backend Analytics Unavailable'}
            </span>
          </div>
          <h1 style={{ marginTop: 10 }}>Class Insights Dashboard</h1>
          <p>
            Monitor student mastery, misconception hotspots, CO1–CO5 attainment, and
            individual student progress from live FastAPI analytics.
          </p>
        </div>

        <div className="controls">
          <button
            type="button"
            className="secondary"
            disabled={loading}
            onClick={() => void load(filters)}
          >
            {loading ? 'Refreshing...' : 'Refresh live data'}
          </button>
          <Link className="button ghost" to="/faculty/ai-review">
            AI Tutor 100-Reply Review
          </Link>
        </div>
      </div>

      {error && (
        <div className="notice danger" role="alert">
          <p>{error}</p>
        </div>
      )}

      <section className="card">
        <p className="eyebrow">FILTERS</p>
        <div className="controls">
          <label className="field">
            Unit
            <select
              value={filters.unit}
              onChange={(e) =>
                setFilters({
                  ...filters,
                  unit: e.target.value === 'ALL' ? 'ALL' : Number(e.target.value),
                })
              }
            >
              <option value="ALL">All units</option>
              {units.map((u) => (
                <option key={u.unit} value={u.unit}>
                  Unit {u.unit}
                </option>
              ))}
            </select>
          </label>

          <label className="field">
            Topic
            <select
              value={filters.topicId}
              onChange={(e) => setFilters({ ...filters, topicId: e.target.value })}
            >
              <option value="ALL">All topics</option>
              {allTopics.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.id}
                </option>
              ))}
            </select>
          </label>

          <label className="field">
            Section
            <select
              value={filters.section}
              onChange={(e) => setFilters({ ...filters, section: e.target.value })}
            >
              <option value="ALL">All sections</option>
              {sectionOptions.map((sec) => (
                <option key={sec} value={sec}>
                  {sec}
                </option>
              ))}
            </select>
          </label>

          <label className="field">
            Assessment Type
            <select
              value={filters.assessmentType}
              onChange={(e) =>
                setFilters({
                  ...filters,
                  assessmentType: e.target.value as AssessmentTypeFilter,
                })
              }
            >
              <option value="ALL">All types</option>
              <option value="practice">Practice</option>
              <option value="assignment">Assignments</option>
              <option value="prelab">Pre-Lab</option>
            </select>
          </label>

          <label className="field">
            From
            <input
              type="date"
              value={filters.dateFrom}
              onChange={(e) => setFilters({ ...filters, dateFrom: e.target.value })}
            />
          </label>

          <label className="field">
            To
            <input
              type="date"
              value={filters.dateTo}
              onChange={(e) => setFilters({ ...filters, dateTo: e.target.value })}
            />
          </label>
        </div>
      </section>

      <section className="card">
        <p className="eyebrow">CLASS OVERVIEW</p>
        {loading ? (
          <p style={{ margin: 0 }}>Loading class analytics...</p>
        ) : (
          <>
            <div className="kpi-grid">
              <div className="kpi-box">
                <small>Enrolled Students</small>
                <strong>{data.enrolledStudents}</strong>
              </div>
              <div className="kpi-box">
                <small>Active Students</small>
                <strong>{data.activeStudents}</strong>
              </div>
              <div className="kpi-box">
                <small>Questions Attempted</small>
                <strong>{data.totalQuestionsAttempted}</strong>
              </div>
              <div className="kpi-box">
                <small>Overall Mastery</small>
                <strong>
                  {data.overallMasteryPercent !== null
                    ? `${data.overallMasteryPercent}%`
                    : '—'}
                </strong>
              </div>
              <div className="kpi-box">
                <small>Avg Assessment Score</small>
                <strong>
                  {data.averageAssessmentScore !== null
                    ? `${data.averageAssessmentScore}%`
                    : '—'}
                </strong>
              </div>
              <div className="kpi-box">
                <small>Top Misconception Topic</small>
                <strong>
                  {topMisconception
                    ? `${topMisconception.topicId} (${topMisconception.percentage}%)`
                    : '—'}
                </strong>
              </div>
            </div>

            <h3 style={{ marginTop: 18 }}>Recent Class Activity</h3>
            {data.recentActivity.length === 0 ? (
              <p style={{ margin: 0 }}>
                No class activity recorded from the backend yet. Click{' '}
                <strong>Load Demo Preview Dataset</strong> above to inspect the UI
                layout.
              </p>
            ) : (
              <div className="table-list">
                {data.recentActivity.map((act) => (
                  <div key={act.id} className="topic-item" style={{ padding: 12 }}>
                    <div className="controls" style={{ justifyContent: 'space-between' }}>
                      <span>{act.summary}</span>
                      <small>{new Date(act.timestamp).toLocaleString()}</small>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </section>

      <MisconceptionHeatmap
        cells={data.heatmapCells}
        unitFilter={filters.unit}
        topicFilter={filters.topicId}
      />

      <COAttainmentPanel
        records={data.coRecords}
        unitFilter={filters.unit}
        sectionFilter={filters.section}
      />

      {(data.weakestTopics?.length || data.hintUsageByTopic?.length) ? (
        <section className="card">
          <p className="eyebrow">TOPIC ROLLUPS (LIVE BACKEND)</p>
          <h2>Accuracy, Hint Usage &amp; Doubt Volume</h2>
          <div className="table-list">
            {(data.weakestTopics ?? []).map((item) => {
              const hints = data.hintUsageByTopic?.find((h) => h.topic === item.topic);
              const doubts = data.doubtVolumeByTopic?.[item.topic] ?? 0;
              return (
                <div key={item.topic} className="topic-item">
                  <div className="controls" style={{ justifyContent: 'space-between' }}>
                    <strong>{item.topic}</strong>
                    <div className="topic-meta">
                      <span className="badge">{item.accuracy}% accuracy</span>
                      <span className="badge neutral">{item.attempts} attempts</span>
                      {hints && (
                        <span className="badge neutral">Avg hints: {hints.avg_hints}</span>
                      )}
                      <span className="badge neutral">Doubts: {doubts}</span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      ) : null}

      <StudentDrilldown students={data.students} sectionFilter={filters.section} />
    </FacultyRoleGate>
  );
}
