import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { completeOnboarding } from '../api/auth';
import type { AuthSession } from '../types/domain';

interface OnboardingPageProps {
  session: AuthSession | null;
  onUpdated: (session: AuthSession) => void;
}

const DEPARTMENTS = ['CSE', 'CD', 'CY', 'AIML'] as const;

function inferDepartmentFromEmail(email: string): string {
  const lower = email.toLowerCase();
  if (lower.includes('.cd')) return 'CD';
  if (lower.includes('.cy')) return 'CY';
  if (lower.includes('.ai')) return 'AIML';
  if (lower.includes('.cs')) return 'CSE';
  return 'CSE';
}

export function OnboardingPage({ session, onUpdated }: OnboardingPageProps) {
  const navigate = useNavigate();
  const [department, setDepartment] = useState(
    session?.section ?? (session ? inferDepartmentFromEmail(session.email) : 'CSE'),
  );
  const [saving, setSaving] = useState(false);

  if (!session) {
    return (
      <div className="auth-card">
        <p className="eyebrow">STUDENT ONBOARDING</p>
        <h1>Sign in first</h1>
        <p>You need an active RVCE session before selecting your department.</p>
        <Link className="button" to="/login">
          Go to sign in
        </Link>
      </div>
    );
  }

  async function handleSave(event: FormEvent) {
    event.preventDefault();
    if (!session) return;
    setSaving(true);
    const updated = await completeOnboarding(session, department);
    setSaving(false);
    onUpdated(updated);
    navigate('/syllabus');
  }

  return (
    <div className="auth-card">
      <p className="eyebrow">COURSE ONBOARDING · CS234AI</p>
      <h1>Confirm your department</h1>
      <p>
        Your email <strong>{session.email}</strong> was not matched to a pre-imported roster
        entry. Pick your department so lab schedules and class insights align.
      </p>

      <section className="card">
        <form onSubmit={handleSave} className="table-list">
          <label className="field">
            Department
            <select value={department} onChange={(e) => setDepartment(e.target.value)}>
              {DEPARTMENTS.map((dept) => (
                <option key={dept} value={dept}>
                  {dept}
                </option>
              ))}
            </select>
          </label>

          <div className="controls">
            <button type="submit" disabled={saving}>
              {saving ? 'Saving department...' : 'Save department & continue'}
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
