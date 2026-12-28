import { useEffect, useRef, useState } from 'react';
import {
  BrowserRouter,
  Link,
  NavLink,
  Navigate,
  Route,
  Routes,
  useLocation,
  useNavigate,
} from 'react-router-dom';
import { fetchSession, signOut } from './api/auth';
import { NotificationBell } from './components/notifications/NotificationBell';
import { ProfileMenu } from './components/shell/ProfileMenu';
import {
  BackOverrideProvider,
  getRouteParent,
  useBackOverrideState,
} from './navigation';
import { AccountPage } from './pages/AccountPage';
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
import { AdminConsolePage } from './pages/faculty/AdminConsolePage';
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

const SIDEBAR_STORAGE_KEY = 'adld-sidebar-open';

function readStoredSidebarOpen(): boolean {
  try {
    const raw = window.localStorage.getItem(SIDEBAR_STORAGE_KEY);
    return raw === null ? true : raw === 'true';
  } catch {
    return true;
  }
}

function useIsMobileViewport(): boolean {
  const [isMobile, setIsMobile] = useState<boolean>(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return false;
    }
    return window.matchMedia('(max-width: 900px)').matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return;
    }
    const mq = window.matchMedia('(max-width: 900px)');
    const onChange = () => setIsMobile(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  return isMobile;
}

function AppShell() {
  const location = useLocation();
  const navigate = useNavigate();
  const sidebarRef = useRef<HTMLElement>(null);
  const isMobile = useIsMobileViewport();
  const backOverride = useBackOverrideState();

  const [dark, setDark] = useState<boolean>(() =>
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-color-scheme: dark)').matches,
  );
  const [session, setSession] = useState<AuthSession | null>(null);
  const [sessionChecked, setSessionChecked] = useState<boolean>(false);
  const [desktopSidebarOpen, setDesktopSidebarOpen] = useState<boolean>(
    readStoredSidebarOpen,
  );
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState<boolean>(false);

  useEffect(() => {
    fetchSession()
      .then(setSession)
      .finally(() => setSessionChecked(true));
  }, []);

  // Close mobile overlay drawer on navigation or switch back to desktop.
  useEffect(() => {
    setMobileDrawerOpen(false);
  }, [location.pathname, isMobile]);

  const isPanelOpen = isMobile ? mobileDrawerOpen : desktopSidebarOpen;

  // Keep closed sidebar non-focusable for keyboard/screen-reader users.
  useEffect(() => {
    const el = sidebarRef.current as (HTMLElement & { inert: boolean }) | null;
    if (el) {
      el.inert = !isPanelOpen;
    }
  }, [isPanelOpen]);

  // Close mobile overlay drawer with Escape.
  useEffect(() => {
    if (!isMobile || !mobileDrawerOpen) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setMobileDrawerOpen(false);
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isMobile, mobileDrawerOpen]);

  function handleToggleSidebar() {
    if (isMobile) {
      setMobileDrawerOpen((prev) => !prev);
      return;
    }
    setDesktopSidebarOpen((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(SIDEBAR_STORAGE_KEY, String(next));
      } catch {
        // Ignore storage errors (e.g. private browsing restrictions).
      }
      return next;
    });
  }

  function handleNavLinkClick() {
    if (isMobile) {
      setMobileDrawerOpen(false);
    }
  }

  const isFacultyRoute = location.pathname.startsWith('/faculty');
  const routeParent = getRouteParent(location.pathname);
  const backAction = backOverride
    ? { label: backOverride.label, onClick: backOverride.onBack }
    : routeParent
      ? {
          label: `Back to ${routeParent.label}`,
          onClick: () => navigate(routeParent.to),
        }
      : null;

  async function handleSignOut() {
    await signOut();
    setSession(null);
  }

  return (
    <div
      className={`app-shell ${isFacultyRoute ? 'faculty-mode' : ''} ${
        isPanelOpen ? 'sidebar-open' : 'sidebar-closed'
      }`}
      data-theme={dark ? 'dark' : 'light'}
    >
      <header className="topbar">
        <div className="topbar-left">
          <Link className="brand" to="/" aria-label="RVCE home">
            <img src="/rvce-logo.png" alt="RVCE" className="brand-logo" />
          </Link>

          <button
            type="button"
            className="icon-btn sidebar-toggle-btn"
            aria-expanded={isPanelOpen}
            aria-controls="app-sidebar"
            aria-label={isPanelOpen ? 'Close navigation panel' : 'Open navigation panel'}
            title={isPanelOpen ? 'Close navigation panel' : 'Open navigation panel'}
            onClick={handleToggleSidebar}
          >
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <rect x="3" y="3" width="18" height="18" rx="2" />
              <path d="M9 3v18" />
            </svg>
          </button>

          {backAction && (
            <button
              type="button"
              className="icon-btn topbar-back-btn"
              aria-label={backAction.label}
              title={backAction.label}
              onClick={backAction.onClick}
            >
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M19 12H5" />
                <path d="m12 19-7-7 7-7" />
              </svg>
            </button>
          )}
        </div>

        <div className="topbar-actions">
          {session && <NotificationBell />}

          <button
            type="button"
            className="secondary theme-toggle-btn"
            onClick={() => setDark(!dark)}
          >
            {dark ? 'Light theme' : 'Dark theme'}
          </button>

          <ProfileMenu
            session={session}
            isFacultyRoute={isFacultyRoute}
            onSignOut={handleSignOut}
          />
        </div>
      </header>

      {isMobile && mobileDrawerOpen && (
        <div
          className="sidebar-backdrop"
          aria-hidden="true"
          onClick={() => setMobileDrawerOpen(false)}
        />
      )}

      <aside
        id="app-sidebar"
        ref={sidebarRef}
        className={`sidebar ${isPanelOpen ? 'is-open' : 'is-closed'}`}
        aria-hidden={!isPanelOpen}
      >
        <p className="eyebrow">RVCE · CS234AI</p>
        {session ? (
          <nav aria-label="Student navigation">
            <NavLink end to="/" onClick={handleNavLinkClick}>
              Overview
            </NavLink>
            <NavLink to="/syllabus" onClick={handleNavLinkClick}>
              Syllabus
            </NavLink>
            <NavLink to="/lab" onClick={handleNavLinkClick}>
              Virtual lab
            </NavLink>
            <NavLink to="/practice" onClick={handleNavLinkClick}>
              Practice
            </NavLink>
            <NavLink to="/assignments" onClick={handleNavLinkClick}>
              Assignments
            </NavLink>
            <NavLink to="/announcements" onClick={handleNavLinkClick}>
              Announcements
            </NavLink>
            <NavLink to="/doubts" onClick={handleNavLinkClick}>
              Doubt Hub
            </NavLink>
            <NavLink to="/prelab" onClick={handleNavLinkClick}>
              Pre-Lab
            </NavLink>
            <NavLink to="/lab-notebook" onClick={handleNavLinkClick}>
              Lab Notebook
            </NavLink>
          </nav>
        ) : (
          <nav aria-label="Sign-in navigation">
            <NavLink to="/login" onClick={handleNavLinkClick}>
              Sign in with RVCE
            </NavLink>
          </nav>
        )}

        {session && (session.role === 'faculty' || session.role === 'ta' || session.role === 'admin') && (
        <div className="rail-divider">
          <p className="eyebrow">FACULTY PORTAL</p>
          <nav aria-label="Faculty navigation">
            <NavLink end to="/faculty" onClick={handleNavLinkClick}>
              Faculty Home
            </NavLink>
            <NavLink to="/faculty/insights" onClick={handleNavLinkClick}>
              Class Insights
            </NavLink>
            <NavLink to="/faculty/projects" onClick={handleNavLinkClick}>
              EL Projects
            </NavLink>
            <NavLink to="/faculty/assignments" onClick={handleNavLinkClick}>
              Assignments
            </NavLink>
            <NavLink to="/faculty/announcements" onClick={handleNavLinkClick}>
              Announcements
            </NavLink>
            <NavLink to="/faculty/videos" onClick={handleNavLinkClick}>
              YouTube Queue
            </NavLink>
            <NavLink to="/faculty/questions" onClick={handleNavLinkClick}>
              Question Editor
            </NavLink>
            <NavLink to="/faculty/pilot" onClick={handleNavLinkClick}>
              Pilot Readiness
            </NavLink>
            <NavLink to="/faculty/ai-review" onClick={handleNavLinkClick}>
              AI Tutor Review
            </NavLink>
            <NavLink to="/faculty/admin" onClick={handleNavLinkClick}>
              Admin Console
            </NavLink>
          </nav>
        </div>
        )}

        <p className="rail-note">
          Applied Digital Logic Design
          <br />
          &amp; Computer Organization
        </p>
      </aside>

      <main className="main-content">
        {!sessionChecked && location.pathname !== '/login' ? (
          <section className="card">
            <p className="eyebrow">RVCE · CS234AI</p>
            <h1>Checking your RVCE session</h1>
            <p role="status">Verifying sign-in before opening course materials...</p>
          </section>
        ) : !session ? (
          <Routes>
            <Route path="/login" element={<LoginPage onSignedIn={setSession} />} />
            <Route path="*" element={<Navigate to="/login" replace />} />
          </Routes>
        ) : (
        <Routes>
          <Route path="/" element={<OverviewPage session={session} />} />
          <Route path="/login" element={<LoginPage onSignedIn={setSession} />} />
          <Route
            path="/onboarding"
            element={<OnboardingPage session={session} onUpdated={setSession} />}
          />
          <Route
            path="/account"
            element={
              <AccountPage
                session={session}
                onAccountDeleted={() => setSession(null)}
              />
            }
          />
          <Route path="/syllabus" element={<SyllabusPage session={session} />} />
          <Route path="/topics/:topicId" element={<TopicPage session={session} />} />
          <Route path="/topic/:topicId" element={<TopicPage session={session} />} />
          <Route path="/lab/*" element={<LabHostWithSnapshot />} />
          <Route path="/practice" element={<PracticePage />} />
          <Route
            path="/assignments"
            element={<StudentAssignmentsPage session={session} />}
          />
          <Route path="/announcements" element={<StudentAnnouncementsPage />} />
          <Route path="/doubts" element={<DoubtHubPage session={session} />} />
          <Route path="/prelab" element={<PreLabPage session={session} />} />
          <Route path="/lab-notebook" element={<LabNotebookPage />} />

          <Route path="/faculty" element={<FacultyOverviewPage session={session} />} />
          <Route path="/faculty/videos" element={<YouTubeQueuePage session={session} />} />
          <Route path="/faculty/questions" element={<QuestionEditorPage session={session} />} />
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
            path="/faculty/admin"
            element={<AdminConsolePage session={session} />}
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
        )}
      </main>
    </div>
  );
}

export function App() {
  return (
    <BrowserRouter>
      <BackOverrideProvider>
        <AppShell />
      </BackOverrideProvider>
    </BrowserRouter>
  );
}
