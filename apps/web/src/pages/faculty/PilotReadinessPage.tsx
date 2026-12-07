import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { FacultyRoleGate } from '../../components/faculty/FacultyRoleGate';
import {
  addPilotFeedbackNote,
  createEmptyPilotMetrics,
  fetchPilotFeedbackNotes,
  fetchPilotMetrics,
} from '../../services/pilot';
import type {
  AuthSession,
  PilotFeedbackNote,
  PilotMetricsData,
} from '../../types/domain';

const PILOT_TASKS = [
  {
    step: '1. RVCE Sign-In & Onboarding',
    detail: 'Students sign in with @rvce.edu.in, accept DPDP notice, and confirm department (CSE/CD/CY/AIML).',
    route: '/login',
  },
  {
    step: '2. Topic Rail & Virtual Lab',
    detail: 'Walk through Unit II/III Shift Registers on /topic/U2-REGISTERS and capture a simulator snapshot.',
    route: '/topic/U2-REGISTERS',
  },
  {
    step: '3. Practice & Hint Ladder',
    detail: 'Complete assigned problems across numeric/binary/hex, MCQ, truth-table, K-map, and trace formats.',
    route: '/practice',
  },
  {
    step: '4. Doubt Hub & AI Tutor',
    detail: 'Test context-aware AI Tutor queries and escalate one question with snapshot to /doubts.',
    route: '/doubts',
  },
  {
    step: '5. Pre-Lab & Lab Notebook',
    detail: 'Complete IC Pin Quiz + Truth-Table check on /prelab and log one experiment in /lab-notebook.',
    route: '/prelab',
  },
];

export function PilotReadinessPage({ session }: { session: AuthSession | null }) {
  const [metrics, setMetrics] = useState<PilotMetricsData>(() =>
    createEmptyPilotMetrics(),
  );
  const [notes, setNotes] = useState<PilotFeedbackNote[]>(() =>
    fetchPilotFeedbackNotes(),
  );
  const [role, setRole] = useState<PilotFeedbackNote['participantRole']>('student');
  const [category, setCategory] =
    useState<PilotFeedbackNote['category']>('onboarding');
  const [summary, setSummary] = useState('');

  useEffect(() => {
    fetchPilotMetrics().then(setMetrics);
  }, []);

  function handleAddNote(e: FormEvent) {
    e.preventDefault();
    if (!summary.trim()) return;
    const next = addPilotFeedbackNote({
      id: `pilot-fb-${Date.now()}`,
      participantRole: role,
      category,
      summary: summary.trim(),
      createdAt: new Date().toISOString(),
    });
    setNotes(next);
    setSummary('');
  }

  return (
    <FacultyRoleGate session={session}>
      <div className="controls" style={{ justifyContent: 'space-between' }}>
        <div>
          <div className="topic-meta">
            <span className="role-chip">Faculty Portal</span>
            <span className={`badge ${metrics.source === 'api' ? 'success' : 'neutral'}`}>
              {metrics.source === 'api'
                ? 'Live Backend Pilot Metrics'
                : 'Awaiting Live Pilot Data'}
            </span>
          </div>
          <h1 style={{ marginTop: 10 }}>Pilot Readiness (30–50 Junior Students)</h1>
          <p>
            Coordinate the live CS234AI junior pilot, track real onboarding and usage
            metrics, and log structured participant feedback.
          </p>
        </div>

        <Link className="button" to="/faculty/ai-review">
          Open 100-Response AI Review
        </Link>
      </div>

      <section className="card">
        <p className="eyebrow">PILOT TRACKING METRICS</p>
        <div className="kpi-grid">
          <div className="kpi-box">
            <small>Target Cohort</small>
            <strong>{metrics.targetRange}</strong>
          </div>
          <div className="kpi-box">
            <small>Students Onboarded</small>
            <strong>{metrics.onboardedStudents}</strong>
          </div>
          <div className="kpi-box">
            <small>Active Users</small>
            <strong>{metrics.activeUsers}</strong>
          </div>
          <div className="kpi-box">
            <small>Questions Attempted</small>
            <strong>{metrics.questionsAttempted}</strong>
          </div>
          <div className="kpi-box">
            <small>Practice Completion</small>
            <strong>
              {metrics.practiceCompletionPercent !== null
                ? `${metrics.practiceCompletionPercent}%`
                : '—'}
            </strong>
          </div>
          <div className="kpi-box">
            <small>Doubts Posted / Resolved</small>
            <strong>
              {metrics.doubtsPosted} / {metrics.doubtsResolved}
            </strong>
          </div>
          <div className="kpi-box">
            <small>AI Tutor Queries</small>
            <strong>{metrics.aiTutorQueries}</strong>
          </div>
          <div className="kpi-box">
            <small>Pre-Lab / Lab Notebook</small>
            <strong>
              {metrics.preLabCompleted} / {metrics.labNotebookEntries}
            </strong>
          </div>
        </div>
      </section>

      <section className="card">
        <p className="eyebrow">JUNIOR PILOT WORKFLOW CHECKLIST</p>
        <h2>Student Pilot Runbook</h2>
        <div className="table-list">
          {PILOT_TASKS.map((task) => (
            <div key={task.step} className="topic-item">
              <div className="controls" style={{ justifyContent: 'space-between' }}>
                <strong>{task.step}</strong>
                <Link className="button ghost" to={task.route}>
                  Open route
                </Link>
              </div>
              <p style={{ margin: '6px 0 0' }}>{task.detail}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="card">
        <p className="eyebrow">PARTICIPANT FEEDBACK LOG</p>
        <h2>Record Real Pilot Feedback</h2>
        <form onSubmit={handleAddNote} className="table-list">
          <div className="controls">
            <label className="field">
              Participant Role
              <select
                value={role}
                onChange={(e) =>
                  setRole(e.target.value as PilotFeedbackNote['participantRole'])
                }
              >
                <option value="student">Student</option>
                <option value="faculty">Faculty</option>
                <option value="ta">TA</option>
              </select>
            </label>

            <label className="field">
              Area
              <select
                value={category}
                onChange={(e) =>
                  setCategory(e.target.value as PilotFeedbackNote['category'])
                }
              >
                <option value="onboarding">Onboarding</option>
                <option value="simulators">Simulators</option>
                <option value="practice">Practice &amp; Hints</option>
                <option value="doubts">Doubt Hub</option>
                <option value="ai-tutor">AI Tutor</option>
                <option value="lab">Pre-Lab &amp; Notebook</option>
              </select>
            </label>
          </div>

          <label className="field">
            Observation / Feedback
            <textarea
              rows={2}
              required
              placeholder="Record actual student/faculty feedback observed during the pilot..."
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
            />
          </label>

          <button type="submit">Log feedback</button>
        </form>

        {notes.length > 0 && (
          <div className="table-list" style={{ marginTop: 16 }}>
            {notes.map((n) => (
              <div key={n.id} className="topic-item">
                <div className="topic-meta">
                  <span className="badge">{n.participantRole}</span>
                  <span className="badge neutral">{n.category}</span>
                  <small>{new Date(n.createdAt).toLocaleString()}</small>
                </div>
                <p style={{ margin: '6px 0 0' }}>{n.summary}</p>
              </div>
            ))}
          </div>
        )}
      </section>
    </FacultyRoleGate>
  );
}
