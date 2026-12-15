import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { completeOnboarding } from '../api/auth';
import type { AuthSession } from '../types/domain';

interface OnboardingPageProps {
  session: AuthSession | null;
  onUpdated: (session: AuthSession) => void;
}

const STANDARD_SECTIONS = ['3A', '3B', '3C', '3D', '3E', '3F'] as const;

export function OnboardingPage({ session, onUpdated }: OnboardingPageProps) {
  const navigate = useNavigate();
  const initialIsStandard =
    session?.section &&
    (STANDARD_SECTIONS as readonly string[]).includes(session.section);

  const [selectedOption, setSelectedOption] = useState<string>(
    initialIsStandard ? (session?.section ?? '3A') : session?.section ? 'OTHER' : '3A',
  );
  const [customSection, setCustomSection] = useState<string>(
    !initialIsStandard && session?.section ? session.section : '',
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!session) {
    return (
      <div className="auth-card">
        <p className="eyebrow">STUDENT ONBOARDING</p>
        <h1>Sign in first</h1>
        <p>You need an active RVCE session before selecting your class section.</p>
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

    const resolvedSection =
      selectedOption === 'OTHER' ? customSection.trim() : selectedOption;

    if (!resolvedSection) {
      setError('Enter your assigned CS234AI section code.');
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
      <h1>Confirm your class section</h1>
      <p>
        Your account <strong>{session.email}</strong> was not matched to a pre-imported
        student roster entry. Select your assigned CS234AI class section so lab schedules
        and section insights align.
      </p>

      <section className="card">
        <form onSubmit={handleSave} className="table-list">
          <label className="field">
            CS234AI Class Section
            <select
              value={selectedOption}
              onChange={(e) => setSelectedOption(e.target.value)}
            >
              {STANDARD_SECTIONS.map((sec) => (
                <option key={sec} value={sec}>
                  Section {sec}
                </option>
              ))}
              <option value="OTHER">Other (enter section code)</option>
            </select>
          </label>

          {selectedOption === 'OTHER' && (
            <label className="field">
              Section Code (e.g. 3CD-A, 3CY-B)
              <input
                type="text"
                required
                maxLength={32}
                placeholder="e.g. 3CD-A"
                value={customSection}
                onChange={(e) => setCustomSection(e.target.value)}
              />
            </label>
          )}

          {error && (
            <div className="notice danger" role="alert">
              <p>{error}</p>
            </div>
          )}

          <div className="controls">
            <button type="submit" disabled={saving}>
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
