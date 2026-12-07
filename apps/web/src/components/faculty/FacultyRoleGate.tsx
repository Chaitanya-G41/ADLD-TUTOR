import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import type { AuthSession } from '../../types/domain';

interface FacultyRoleGateProps {
  session: AuthSession | null;
  children: ReactNode;
}

export function FacultyRoleGate({ session, children }: FacultyRoleGateProps) {
  const allowed =
    session?.role === 'faculty' ||
    session?.role === 'ta' ||
    session?.role === 'admin';

  if (!allowed) {
    return (
      <section className="card" role="alert">
        <div className="topic-meta">
          <span className="role-chip">Faculty Portal</span>
          <span className="badge warn">Access Restricted</span>
        </div>
        <h1 style={{ marginTop: 10 }}>Faculty or TA sign-in required</h1>
        <p>
          Student and guest sessions cannot access class analytics, EL batch grading, or
          publishing tools. In production, Chaitanya&apos;s backend also enforces{' '}
          <code>403 Forbidden</code> on all <code>/api/faculty/*</code> endpoints.
        </p>
        <div className="controls">
          <Link className="button" to="/login">
            Sign in with Faculty / TA account
          </Link>
          <Link className="button secondary" to="/">
            Return to Student Overview
          </Link>
        </div>
      </section>
    );
  }

  return <>{children}</>;
}
