import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { signInWithGoogleStub } from '../api/auth';
import type { AuthSession, UserRole } from '../types/domain';

interface LoginPageProps {
  onSignedIn: (session: AuthSession) => void;
}

export function LoginPage({ onSignedIn }: LoginPageProps) {
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [role, setRole] = useState<UserRole>('student');
  const [dpdpAccepted, setDpdpAccepted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setSubmitting(true);
    const result = await signInWithGoogleStub({ email, name, role, dpdpAccepted });
    setSubmitting(false);

    if (result.error || !result.session) {
      setError(result.error ?? 'Sign-in could not be completed.');
      return;
    }

    onSignedIn(result.session);
    if (result.session.role === 'student' && !result.session.section) {
      navigate('/onboarding');
    } else if (result.session.role === 'faculty' || result.session.role === 'admin') {
      navigate('/faculty');
    } else {
      navigate('/');
    }
  }

  return (
    <div className="auth-card">
      <p className="eyebrow">RVCE GOOGLE WORKSPACE SIGN-IN</p>
      <h1>Sign in to ADLD Tutor</h1>
      <p>
        Access is restricted to verified <code>@rvce.edu.in</code> accounts for CS234AI
        students, TAs, and faculty.
      </p>

      <section className="card">
        <div className="notice">
          <p>
            <strong>DPDP Act 2023 Notice:</strong> Your RVCE email, section assignment, practice
            attempts, and doubt posts are stored solely for CS234AI coursework and lab
            mentoring. Anonymous Doubt Hub posts hide your identity from peers and faculty
            analytics; only audited admin review can inspect abuse flags.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="table-list">
          <label className="field">
            RVCE Email (required)
            <input
              type="email"
              required
              placeholder="name.ai25@rvce.edu.in"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </label>

          <label className="field">
            Display name (local preview)
            <input
              type="text"
              placeholder="Your name"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </label>

          <label className="field">
            Preview role (server verifies real roles in production)
            <select value={role} onChange={(e) => setRole(e.target.value as UserRole)}>
              <option value="student">Student</option>
              <option value="ta">Teaching Assistant (TA)</option>
              <option value="faculty">Faculty</option>
            </select>
          </label>

          <label className="checkbox-row">
            <input
              type="checkbox"
              checked={dpdpAccepted}
              onChange={(e) => setDpdpAccepted(e.target.checked)}
            />
            <span>
              I acknowledge the DPDP notice and consent to using my <code>@rvce.edu.in</code>{' '}
              account for CS234AI learning and lab records.
            </span>
          </label>

          {error && (
            <div className="notice danger" role="alert">
              <p>{error}</p>
            </div>
          )}

          <div className="controls">
            <button type="submit" disabled={submitting}>
              {submitting ? 'Signing in...' : 'Continue with Google (@rvce.edu.in)'}
            </button>
          </div>
        </form>

        <p style={{ marginTop: 16, fontSize: 13 }}>
          Note: Live Google OAuth verification (<code>GOOGLE_CLIENT_ID</code>,{' '}
          <code>hd=rvce.edu.in</code>, server-side cookies) runs once backend auth endpoints
          are connected. Until then, this form starts a local UI preview session only.
        </p>
      </section>
    </div>
  );
}
