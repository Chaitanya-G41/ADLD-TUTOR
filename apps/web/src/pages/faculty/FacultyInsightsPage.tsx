import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { COAttainmentPanel } from '../../components/faculty/COAttainmentPanel';
import { FacultyRoleGate } from '../../components/faculty/FacultyRoleGate';
import { MisconceptionHeatmap } from '../../components/faculty/MisconceptionHeatmap';
import { StudentDrilldown } from '../../components/faculty/StudentDrilldown';
import { allTopics, units } from '../../content';
import {
  createDemoPreviewInsights,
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
  const [demoMode, setDemoMode] = useState(false);

  async function load(activeFilters: InsightsFilters) {
    if (demoMode) return;
    setLoading(true);
    setError(null);
    const res = await fetchFacultyInsights(activeFilters);
    setData(res.data);
    setError(res.error);
    setLoading(false);
  }

  useEffect(() => {
    load(filters);
  }, [
    filters.unit,
    filters.topicId,
    filters.section,
    filters.dateFrom,
    filters.dateTo,
    filters.assessmentType,
    demoMode,
  ]);

  function handleToggleDemo() {
    if (!demoMode) {
      setDemoMode(true);
      setData(createDemoPreviewInsights());
      setLoading(false);
    } else {
      setDemoMode(false);
      setData(createEmptyInsightsData());
    }
  }

  const topMisconception = [...data.heatmapCells].sort(
    (a, b) => b.percentage - a.percentage,
  )[0];

  return (
    <FacultyRoleGate session={session}>
      <div className="controls" style={{ justifyContent: 'space-between' }}>
        <div>
          <div className="topic-meta">
            <span className="role-chip">Faculty Portal</span>
            <span className={`badge ${data.source === 'api' ? 'success' : 'warn'}`}>
              {data.source === 'api'
                ? 'Live API Data'
                : data.source === 'demo-preview'
                  ? 'DEMO PREVIEW DATA (NOT REAL CLASS METRICS)'
                  : 'Awaiting Backend Analytics'}
            </span>
          </div>
          <h1 style={{ marginTop: 10 }}>Class Insights Dashboard</h1>
          <p>
            Monitor student mastery, misconception hotspots, CO1–CO5 attainment, and
            individual student progress.
          </p>
        </div>

        <div className="controls">
          <button type="button" className="secondary" onClick={handleToggleDemo}>
            {demoMode ? 'Exit Demo Preview' : 'Load Demo Preview Dataset'}
          </button>
          <Link className="button ghost" to="/faculty/ai-review">
            AI Tutor 100-Reply Review
          </Link>
        </div>
      </div>

      {demoMode && (
        <div className="notice warn" role="note">
          <p>
            <strong>Demo Preview Active:</strong> Figures shown below are synthetic UI
            preview fixtures for testing charts, heatmap drill-downs, and threshold
            sliders—never real RVCE class performance.
          </p>
        </div>
      )}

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
            Department / Section
            <select
              value={filters.section}
              onChange={(e) => setFilters({ ...filters, section: e.target.value })}
            >
              <option value="ALL">All departments</option>
              <option value="CSE">CSE</option>
              <option value="CD">CD</option>
              <option value="CY">CY</option>
              <option value="AIML">AIML</option>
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

      <COAttainmentPanel records={data.coRecords} unitFilter={filters.unit} />

      <StudentDrilldown students={data.students} sectionFilter={filters.section} />
    </FacultyRoleGate>
  );
}
