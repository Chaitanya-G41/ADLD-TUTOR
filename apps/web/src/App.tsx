import { useEffect, useRef, useState } from 'react';
import {
  BrowserRouter,
  Link,
  NavLink,
  Route,
  Routes,
  useLocation,
  useNavigate,
} from 'react-router-dom';
import { fetchSession, signOut } from './api/auth';
import { NotificationBell } from './components/notifications/NotificationBell';
import { DoubtHubPage } from './pages/DoubtHubPage';
import { LabNotebookPage } from './pages/LabNotebookPage';
import { LoginPage } from './pages/LoginPage';
import { OnboardingPage } from './pages/OnboardingPage';
import { OverviewPage } from './pages/OverviewPage';
import { PracticePage } from './pages/PracticePage';
import { PreLabPage } from './pages/PreLabPage';
import { StudentAnnouncementsPage } from './pages/StudentAnnouncementsPage';
import { StudentAssignmentsPage } from './pages/StudentAssignmentsPage';
import { SyllabusPage } from './pages/SyllabusPage';
import { TopicPage } from './pages/TopicPage';
import { AITutorReviewPage } from './pages/faculty/AITutorReviewPage';
import { ELProjectsPage } from './pages/faculty/ELProjectsPage';
import { FacultyAnnouncementsPage } from './pages/faculty/FacultyAnnouncementsPage';
import { FacultyAssignmentsPage } from './pages/faculty/FacultyAssignmentsPage';
import { FacultyInsightsPage } from './pages/faculty/FacultyInsightsPage';
import { FacultyOverviewPage } from './pages/faculty/FacultyOverviewPage';
import { PilotReadinessPage } from './pages/faculty/PilotReadinessPage';
import { QuestionEditorPage } from './pages/faculty/QuestionEditorPage';
import { YouTubeQueuePage } from './pages/faculty/YouTubeQueuePage';
import { captureSnapshotFromDom } from './services/snapshot';
import { LabRoutes } from './simulators/LabRoutes';
import { findSimulator } from './simulators/registry';
import type { AuthSession } from './types/domain';

function LabHostWithSnapshot() {
  const location = useLocation();
  const navigate = useNavigate();
  const containerRef = useRef<HTMLDivElement>(null);
  const [capturedMsg, setCapturedMsg] = useState<string | null>(null);

  const slug = location.pathname.replace(/^\/lab\/?/, '').split('/')[0];
  const sim = slug ? findSimulator(slug) : undefined;

  function capture() {
    if (!sim) return null;
    const snap = captureSnapshotFromDom({
      simulatorId: sim.id,
      simulatorTitle: sim.title,
      route: location.pathname,
      container: containerRef.current,
    });
    setCapturedMsg(`Snapshot saved (${snap.stateSummary})`);
    return snap;
  }

  return (
    <div ref={containerRef}>
      {sim && (
        <div className="card no-print" style={{ marginTop: 0, padding: 14 }}>
          <div className="controls" style={{ justifyContent: 'space-between' }}>
            <span className="badge">Active simulator: {sim.title}</span>
            <div className="controls" style={{ gap: 8 }}>
              <button type="button" className="secondary" onClick={capture}>
                Capture snapshot
              </button>
              <button
                type="button"
                onClick={() => {
                  const snap = capture();
                  navigate('/doubts', {
                    state: {
                      title: `Question on ${sim.title}`,
                      snapshot: snap,
                    },
                  });
                }}
              >
                Ask Doubt with snapshot
              </button>
            </div>
          </div>
          {capturedMsg && (
            <p style={{ margin: '8px 0 0', fontSize: 13 }}>{capturedMsg}</p>
          )}
        </div>
      )}
      <LabRoutes />
    </div>
  );
}

function AppShell() {
  const location = useLocation();
  const [dark, setDark] = useState(false);
  const [session, setSession] = useState<AuthSession | null>(null);

  useEffect(() => {
    fetchSession().then(setSession);
  }, []);

  const isFacultyRoute = location.pathname.startsWith('/faculty');

  async function handleSignOut() {
    await signOut();
    setSession(null);
  }

  return (
    <div
      className={`app-shell ${isFacultyRoute ? 'faculty-mode' : ''}`}
      data-theme={dark ? 'dark' : 'light'}
    >
      <header className="topbar">
        <Link className="brand" to="/">
          <strong>◈ ADLD</strong>
          <span>/ tutor &amp; virtual lab</span>
        </Link>

        <div className="topbar-actions">
          {isFacultyRoute ? (
            <span className="role-chip">Faculty Portal</span>
          ) : session ? (
            <span className="role-chip">
              {session.role}
              {session.section ? ` · ${session.section}` : ''}
            </span>
          ) : (
            <span className="role-chip">Guest preview</span>
          )}

          <NotificationBell />

          <button type="button" className="secondary" onClick={() => setDark(!dark)}>
            {dark ? 'Light theme' : 'Dark theme'}
          </button>

          {session ? (
            <button type="button" className="ghost" onClick={handleSignOut}>
              Sign out ({session.name})
            </button>
          ) : (
            <Link className="button" to="/login">
              RVCE Sign in
            </Link>
          )}
        </div>
      </header>

      <aside className="sidebar">
        <p className="eyebrow">RVCE · CS234AI</p>
        <nav aria-label="Student navigation">
          <NavLink end to="/">
            Overview
          </NavLink>
          <NavLink to="/syllabus">Syllabus</NavLink>
          <NavLink to="/lab">Virtual lab</NavLink>
          <NavLink to="/practice">Practice</NavLink>
          <NavLink to="/assignments">Assignments</NavLink>
          <NavLink to="/announcements">Announcements</NavLink>
          <NavLink to="/doubts">Doubt Hub</NavLink>
          <NavLink to="/prelab">Pre-Lab</NavLink>
          <NavLink to="/lab-notebook">Lab Notebook</NavLink>
        </nav>

        <div className="rail-divider">
          <p className="eyebrow">FACULTY PORTAL</p>
          <nav aria-label="Faculty navigation">
            <NavLink end to="/faculty">
              Faculty Home
            </NavLink>
            <NavLink to="/faculty/insights">Class Insights</NavLink>
            <NavLink to="/faculty/projects">EL Projects</NavLink>
            <NavLink to="/faculty/assignments">Assignments</NavLink>
            <NavLink to="/faculty/announcements">Announcements</NavLink>
            <NavLink to="/faculty/videos">YouTube Queue</NavLink>
            <NavLink to="/faculty/questions">Question Editor</NavLink>
            <NavLink to="/faculty/pilot">Pilot Readiness</NavLink>
            <NavLink to="/faculty/ai-review">AI Tutor Review</NavLink>
          </nav>
        </div>

        <p className="rail-note">
          Applied Digital Logic Design
          <br />
          &amp; Computer Organization
        </p>
      </aside>

      <main className="main-content">
        <Routes>
          <Route path="/" element={<OverviewPage session={session} />} />
          <Route path="/login" element={<LoginPage onSignedIn={setSession} />} />
          <Route
            path="/onboarding"
            element={<OnboardingPage session={session} onUpdated={setSession} />}
          />
          <Route path="/syllabus" element={<SyllabusPage />} />
          <Route path="/topic/:topicId" element={<TopicPage session={session} />} />
          <Route path="/lab/*" element={<LabHostWithSnapshot />} />
          <Route path="/practice" element={<PracticePage />} />
          <Route
            path="/assignments"
            element={<StudentAssignmentsPage session={session} />}
          />
          <Route path="/announcements" element={<StudentAnnouncementsPage />} />
          <Route path="/doubts" element={<DoubtHubPage session={session} />} />
          <Route path="/prelab" element={<PreLabPage />} />
          <Route path="/lab-notebook" element={<LabNotebookPage />} />

          <Route path="/faculty" element={<FacultyOverviewPage session={session} />} />
          <Route path="/faculty/videos" element={<YouTubeQueuePage />} />
          <Route path="/faculty/questions" element={<QuestionEditorPage />} />
          <Route
            path="/faculty/insights"
            element={<FacultyInsightsPage session={session} />}
          />
          <Route
            path="/faculty/projects"
            element={<ELProjectsPage session={session} />}
          />
          <Route
            path="/faculty/assignments"
            element={<FacultyAssignmentsPage session={session} />}
          />
          <Route
            path="/faculty/announcements"
            element={<FacultyAnnouncementsPage session={session} />}
          />
          <Route
            path="/faculty/pilot"
            element={<PilotReadinessPage session={session} />}
          />
          <Route
            path="/faculty/ai-review"
            element={<AITutorReviewPage session={session} />}
          />
          <Route
            path="*"
            element={
              <section className="card">
                <h1>Page not found</h1>
                <Link className="button" to="/">
                  Back to overview
                </Link>
              </section>
            }
          />
        </Routes>
      </main>
    </div>
  );
}

export function App() {
  return (
    <BrowserRouter>
      <AppShell />
    </BrowserRouter>
  );
}
