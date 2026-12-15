import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { setCsrfToken } from '../api/http';
import { apiFetch, readApiError } from '../api/http';
import type { AuthSession } from '../types/domain';

interface AccountPageProps {
  session: AuthSession | null;
  onAccountDeleted: () => void;
}

export function AccountPage({ session, onAccountDeleted }: AccountPageProps) {
  const navigate = useNavigate();
  const [exporting, setExporting] = useState(false);
  const [exportPreview, setExportPreview] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  if (!session) {
    return (
      <section className="card">
        <p className="eyebrow">ACCOUNT &amp; DPDP PRIVACY</p>
        <h1>Sign in required</h1>
        <p>Sign in with your @rvce.edu.in account to export or erase your coursework data.</p>
        <Link className="button" to="/login">
          Sign in with RVCE
        </Link>
      </section>
    );
  }

  async function handleExport() {
    setError(null);
    setStatusMsg(null);
    setExporting(true);
    try {
      const response = await apiFetch('/api/account/export');
      const ct = response.headers.get('content-type') ?? '';
      if (!response.ok || !ct.includes('application/json')) {
        setError(await readApiError(response, 'Could not export account data.'));
        setExporting(false);
        return;
      }
      const payload = await response.json();
      const jsonText = JSON.stringify(payload, null, 2);
      setExportPreview(jsonText);

      const blob = new Blob([jsonText], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `adld-dpdp-export-${session?.userId ?? 'account'}.json`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      setStatusMsg('Account data exported.');
    } catch {
      setError('Could not reach /api/account/export.');
    } finally {
      setExporting(false);
    }
  }

  async function handleDelete() {
    if (!confirmDelete) return;
    setError(null);
    setStatusMsg(null);
    setDeleting(true);
    try {
      const response = await apiFetch('/api/account', { method: 'DELETE' });
      if (!response.ok) {
        setError(await readApiError(response, 'Account deletion failed.'));
        setDeleting(false);
        return;
      }
      setCsrfToken(null);
      onAccountDeleted();
      navigate('/');
    } catch {
      setError('Could not reach /api/account.');
      setDeleting(false);
    }
  }

  return (
    <>
      <p className="eyebrow">ACCOUNT &amp; DPDP ACT 2023 RIGHTS</p>
      <h1>Your Account &amp; Data</h1>
      <p>
        Signed in as <strong>{session.name}</strong> (<code>{session.email}</code> ·{' '}
        {session.role}
        {session.section ? ` · Section ${session.section}` : ''}).
      </p>

      {error && (
        <div className="notice danger" role="alert">
          <p>{error}</p>
        </div>
      )}
      {statusMsg && (
        <div className="notice success" role="status">
          <p>{statusMsg}</p>
        </div>
      )}

      <section className="card">
        <p className="eyebrow">DATA PORTABILITY</p>
        <h2>Export Personal Coursework Data</h2>
        <p>
          Download a JSON copy of your profile, consent version, topic mastery, practice
          attempts, and Doubt Hub threads stored on the backend.
        </p>
        <button type="button" onClick={handleExport} disabled={exporting}>
          {exporting ? 'Exporting...' : 'Export my data (JSON)'}
        </button>

        {exportPreview && (
          <pre className="example-box mono" style={{ marginTop: 14, maxHeight: 280, overflow: 'auto' }}>
            {exportPreview}
          </pre>
        )}
      </section>

      <section className="card" style={{ borderColor: 'var(--danger-border)' }}>
        <p className="eyebrow">DATA ERASURE</p>
        <h2>Delete Account</h2>
        <p>
          Permanently deactivate/erase your personal account and sign out across this browser
          session. This action is recorded in the server audit log.
        </p>
        <label className="checkbox-row" style={{ marginBottom: 14 }}>
          <input
            type="checkbox"
            checked={confirmDelete}
            onChange={(e) => setConfirmDelete(e.target.checked)}
          />
          <span>
            I understand that deleting my account cannot be undone and want to proceed.
          </span>
        </label>
        <button
          type="button"
          className="secondary"
          style={{ borderColor: 'var(--danger-border)', color: 'var(--danger-text)' }}
          disabled={!confirmDelete || deleting}
          onClick={handleDelete}
        >
          {deleting ? 'Deleting account...' : 'Delete my account'}
        </button>
      </section>
    </>
  );
}
