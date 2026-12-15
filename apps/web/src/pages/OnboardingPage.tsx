import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { completeOnboarding } from '../api/auth';
import type { AuthSession } from '../types/domain';

interface OnboardingPageProps {
  session: AuthSession | null;
  onUpdated: (session: AuthSession) => void;
}

const STANDARD_SECTIONS = ['CSE', 'CD', 'CY', 'AIML'] as const;

export function OnboardingPage({ session, onUpdated }: OnboardingPageProps) {
  const navigate = useNavigate();
  const initialIsStandard =
    session?.section &&
    (STANDARD_SECTIONS as readonly string[]).includes(session.section);

  const [selectedOption, setSelectedOption] = useState<string>(
    initialIsStandard ? (session?.section ?? 'CSE') : 'CSE',
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!session) {
    return (
      <div className="auth-card">
        <p className="eyebrow">STUDENT ONBOARDING</p>
        <h1>Sign in first</h1>
        <p>You need an active RVCE session before selecting your section.</p>
        <Link className="button" to="/login">
          Go to sign in
        </Link>
      </div>
    );
  }

  async function handleSave(event: FormEvent) {
    event.preventDefault();
    if (!session) return;
    setError(null);

    const resolvedSection = selectedOption.trim();
    if (!resolvedSection) {
      setError('Select your assigned CS234AI section.');
      return;
    }

    setSaving(true);
    const result = await completeOnboarding(session, resolvedSection);
    setSaving(false);

    if (result.error || !result.session) {
      setError(result.error ?? 'Could not save your section.');
      return;
    }

    onUpdated(result.session);
    navigate('/syllabus');
  }

  return (
    <div className="auth-card">
      <p className="eyebrow">COURSE ONBOARDING · CS234AI</p>
      <h1>Confirm your section</h1>
      <p>
        Your account <strong>{session.email}</strong> was not matched to a pre-imported
        student roster entry. Select your assigned CS234AI section (CSE, CD, CY, or AIML)
        so lab schedules and section insights align.
      </p>

      <section className="card">
        <form onSubmit={handleSave} className="table-list">
          <label className="field">
            CS234AI Section
            <select
              value={selectedOption}
              onChange={(e) => setSelectedOption(e.target.value)}
            >
              {STANDARD_SECTIONS.map((sec) => (
                <option key={sec} value={sec}>
                  {sec}
                </option>
              ))}
            </select>
          </label>

          {error && (
            <div className="notice danger" role="alert">
              <p>{error}</p>
            </div>
          )}

          <div className="controls">
            <button type="submit" disabled={saving} aria-busy={saving}>
              {saving ? 'Saving section...' : 'Save section & continue'}
            </button>
            <Link className="button secondary" to="/syllabus">
              Skip for now
            </Link>
          </div>
        </form>
      </section>
    </div>
  );
}
