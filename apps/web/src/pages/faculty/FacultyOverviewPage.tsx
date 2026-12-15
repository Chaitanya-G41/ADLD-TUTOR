import { Link } from 'react-router-dom';
import { AINotice } from '../../components/AINotice';
import { youtubeSources } from '../../content';
import type { AuthSession } from '../../types/domain';

interface FacultyOverviewPageProps {
  session: AuthSession | null;
}

export function FacultyOverviewPage({ session }: FacultyOverviewPageProps) {
  const isPrivileged =
    session?.role === 'faculty' ||
    session?.role === 'ta' ||
    session?.role === 'admin';

  return (
    <>
      <div className="topic-meta">
        <span className="role-chip">Faculty Portal</span>
        <span className="badge neutral">CS234AI</span>
      </div>
      <h1 style={{ marginTop: 10 }}>Faculty &amp; TA Workspace</h1>
      <p>
        Review incoming YouTube lecture videos, curate practice questions, monitor class
        insights &amp; CO attainment, manage 3-student EL batches, and coordinate the
        junior pilot.
      </p>

      {!isPrivileged && (
        <div className="notice warn" role="note">
          <p>
            <strong>Role Protection Active:</strong> Student and guest preview sessions
            are blocked from analytics, EL batch grading, and pilot tools. Sign in with a
            Faculty or TA account on <Link to="/login">/login</Link> (and in production
            Chaitanya&apos;s API enforces server-side <code>403</code> checks).
          </p>
        </div>
      )}

      <div className="cards">
        <Link to="/faculty/videos">
          <span className="eyebrow">PHASE 1 · ACTIVE</span>
          <h3>YouTube RSS Review Queue</h3>
          <p>Confirm topic mappings, edit chapter timestamps, and publish approved videos.</p>
        </Link>
        <Link to="/faculty/questions">
          <span className="eyebrow">PHASE 2 · ACTIVE</span>
          <h3>Question Bank Editor</h3>
          <p>Author questions, 4-level hints, CO tags, and clear AI review flags.</p>
        </Link>
        <Link to="/faculty/insights">
          <span className="eyebrow">PHASE 4 · ACTIVE</span>
          <h3>Class Insights &amp; CO Attainment</h3>
          <p>Misconception heatmaps, CO1–CO5 attainment thresholds, and student drill-down.</p>
        </Link>
        <Link to="/faculty/projects">
          <span className="eyebrow">PHASE 4 · ACTIVE</span>
          <h3>EL Project Tracker</h3>
          <p>Manage 3-student batches across 3 structured review &amp; grading phases.</p>
        </Link>
        <Link to="/faculty/assignments">
          <span className="eyebrow">PHASE 4 · ACTIVE</span>
          <h3>Assignments Manager</h3>
          <p>Publish CO-mapped assignments, deadlines, and grade student submissions.</p>
        </Link>
        <Link to="/faculty/announcements">
          <span className="eyebrow">PHASE 4 · ACTIVE</span>
          <h3>Announcements &amp; Pilot</h3>
          <p>Send priority announcements and track the 30–50 student pilot &amp; AI audit.</p>
        </Link>
      </div>

      <div className="controls">
        <Link className="button" to="/faculty/pilot">
          Open Pilot Readiness
        </Link>
        <Link className="button secondary" to="/faculty/ai-review">
          Open 100-Response AI Review
        </Link>
        {session?.role === 'admin' && (
          <Link className="button secondary" to="/faculty/admin">
            Open Admin Console
          </Link>
        )}
      </div>

      <section className="card">
        <p className="eyebrow">CONFIGURED VIDEO SOURCES</p>
        <h2>YouTube Channel Policy</h2>
        <div className="table-list">
          {youtubeSources.map((source) => (
            <div className="topic-item" key={source.id}>
              <div className="topic-meta">
                <span className="badge">{source.handle}</span>
                <span className="badge warn">{source.status}</span>
                <span className="badge neutral">{source.publication_policy}</span>
              </div>
              <p style={{ margin: 0 }}>
                Channel URL:{' '}
                <a href={source.url} target="_blank" rel="noreferrer">
                  {source.url}
                </a>{' '}
                · Canonical channel ID:{' '}
                <code>{source.channel_id ?? 'unverified'}</code>
              </p>
            </div>
          ))}
        </div>
      </section>

      <AINotice />
    </>
  );
}
