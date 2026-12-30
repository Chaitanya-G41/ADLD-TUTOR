import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { apiFetch, readApiError } from '../../api/http';
import type { AuthSession } from '../../types/domain';

interface AuditEntry {
  id: string;
  actor_id: string;
  action: string;
  target_type: string;
  target_id: string;
  before: unknown;
  after: unknown;
  ip: string | null;
  created_at: string;
}

const OWNER_ADMIN_EMAIL = 'asnemitha.cd25@rvce.edu.in';

export function AdminConsolePage({ session }: { session: AuthSession | null }) {
  const [flags, setFlags] = useState<Record<string, boolean>>({});
  const [flagKey, setFlagKey] = useState('');
  const [flagEnabled, setFlagEnabled] = useState(true);
  const [killSwitchEnabled, setKillSwitchEnabled] = useState(false);

  const [allowlist, setAllowlist] = useState<Record<string, string>>({});
  const [allowEmail, setAllowEmail] = useState('');
  const [sections, setSections] = useState('');
  const [allowRole, setAllowRole] = useState<'ta' | 'faculty' | 'admin'>('ta');

  const [rosterCsv, setRosterCsv] = useState('usn,name,email,section,branch,semester\n');
  const [revealType, setRevealType] = useState<'thread' | 'post'>('thread');
  const [revealId, setRevealId] = useState('');
  const [revealReason, setRevealReason] = useState('');
  const [revealedInfo, setRevealedInfo] = useState<string | null>(null);

  const [deactivateUserId, setDeactivateUserId] = useState('');
  const [auditEntries, setAuditEntries] = useState<AuditEntry[]>([]);

  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const isOwner = Boolean(
    session && session.email.trim().toLowerCase() === OWNER_ADMIN_EMAIL,
  );
  const isAdmin = Boolean(session && session.role === 'admin' && !session.needsTotp && isOwner);

  async function refreshAdminData() {
    if (!isAdmin) return;
    try {
      const [flagsRes, allowRes, auditRes] = await Promise.all([
        apiFetch('/api/admin/feature-flags'),
        apiFetch('/api/admin/allowlist'),
        apiFetch('/api/admin/audit-log'),
      ]);
      if (flagsRes.ok) {
        const d = (await flagsRes.json()) as { flags?: Record<string, boolean> };
        setFlags(d.flags ?? {});
      }
      if (allowRes.ok) {
        const d = (await allowRes.json()) as { entries?: Record<string, string> };
        setAllowlist(d.entries ?? {});
      }
      if (auditRes.ok) {
        const d = (await auditRes.json()) as { entries?: AuditEntry[] };
        setAuditEntries(d.entries ?? []);
      }
    } catch {
      // Backend unreachable; admin operations remain interactive once connected.
    }
  }

  useEffect(() => {
    refreshAdminData();
  }, [isAdmin]);

  if (!isAdmin) {
    return (
      <section className="card">
        <p className="eyebrow">ADMIN CONSOLE · RESTRICTED</p>
        <h1>Access restricted</h1>
        <p>
          This console and role allowlist management are restricted to the primary course
          administrator account.
        </p>
        <div className="controls">
          <Link className="button" to="/faculty">
            Back to Faculty Home
          </Link>
          <Link className="button secondary" to="/">
            Overview
          </Link>
        </div>
      </section>
    );
  }

  async function handleSaveFlag(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setStatusMsg(null);
    const response = await apiFetch('/api/admin/feature-flags', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ key: flagKey.trim(), enabled: flagEnabled }),
    });
    if (!response.ok) {
      setError(await readApiError(response, 'Failed to update feature flag.'));
      return;
    }
    const data = (await response.json()) as { flags?: Record<string, boolean> };
    setFlags(data.flags ?? {});
    setStatusMsg(`Updated feature flag "${flagKey.trim()}".`);
    setFlagKey('');
    refreshAdminData();
  }

  async function handleTutorKillSwitch(nextEnabled: boolean) {
    setError(null);
    setStatusMsg(null);
    const response = await apiFetch('/api/admin/tutor/kill-switch', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ enabled: nextEnabled }),
    });
    if (!response.ok) {
      setError(await readApiError(response, 'Failed to toggle AI Tutor kill switch.'));
      return;
    }
    setKillSwitchEnabled(nextEnabled);
    setStatusMsg(
      nextEnabled
        ? 'AI Tutor kill switch enabled (retrieval-only fallback enforced).'
        : 'AI Tutor kill switch disabled.',
    );
    refreshAdminData();
  }

  async function handleImportRoster(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setStatusMsg(null);
    const response = await apiFetch('/api/admin/roster/import-csv', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ csv_text: rosterCsv }),
    });
    if (!response.ok) {
      setError(await readApiError(response, 'Roster CSV import failed.'));
      return;
    }
    const data = (await response.json()) as { imported: number };
    setStatusMsg(`Imported ${data.imported} student roster record(s).`);
    refreshAdminData();
  }

  async function handleAddAllowlist(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setStatusMsg(null);
    const response = await apiFetch('/api/admin/allowlist', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: allowEmail.trim(), role: allowRole,
        sections: allowRole === 'faculty' ? sections.split(',').map(s => s.trim()).filter(Boolean) : undefined }),
    });
    if (!response.ok) {
      setError(await readApiError(response, 'Could not update role allowlist.'));
      return;
    }
    setStatusMsg(`Granted ${allowRole} allowlist entry for ${allowEmail.trim()}.`);
    setAllowEmail('');
    refreshAdminData();
  }

  async function handleRemoveAllowlist(email: string) {
    if (!window.confirm(`Remove ${email} from role allowlist (reverts to student)?`)) {
      return;
    }
    setError(null);
    setStatusMsg(null);
    try {
      const response = await apiFetch(
        `/api/admin/allowlist/${encodeURIComponent(email)}`,
        { method: 'DELETE' },
      );
      if (response.status === 404 || response.status === 405 || response.status === 501) {
        setError(
          'Could not remove allowlist entry. To block an account immediately, use User Deactivation below.',
        );
        return;
      }
      if (!response.ok) {
        setError(await readApiError(response, `Could not remove ${email} from allowlist.`));
        return;
      }
      setStatusMsg(`Removed ${email} from role allowlist.`);
      refreshAdminData();
    } catch {
      setError('Could not reach /api/admin/allowlist.');
    }
  }

  async function handleRevealAuthor(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setStatusMsg(null);
    setRevealedInfo(null);
    const response = await apiFetch('/api/admin/doubts/reveal', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        target_type: revealType,
        target_id: revealId.trim(),
        reason: revealReason.trim(),
      }),
    });
    if (!response.ok) {
      setError(await readApiError(response, 'Anonymous identity reveal failed.'));
      return;
    }
    const data = (await response.json()) as {
      author_id: string;
      author_name?: string | null;
      author_email?: string | null;
    };
    setRevealedInfo(
      `${data.author_name ?? 'Unknown'} (${data.author_email ?? data.author_id})`,
    );
    setStatusMsg('Audited identity reveal completed and logged.');
    refreshAdminData();
  }

  async function handleDeactivateUser(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setStatusMsg(null);
    const response = await apiFetch(
      `/api/admin/users/${encodeURIComponent(deactivateUserId.trim())}/deactivate`,
      { method: 'POST' },
    );
    if (!response.ok) {
      setError(await readApiError(response, 'User deactivation failed.'));
      return;
    }
    setStatusMsg(`Deactivated user ${deactivateUserId.trim()}.`);
    setDeactivateUserId('');
    refreshAdminData();
  }

  return (
    <>
      <div className="topic-meta">
        <span className="role-chip">Admin Console</span>
        <span className="badge neutral">Audited Operations</span>
      </div>
      <h1 style={{ marginTop: 10 }}>Course Admin &amp; Governance</h1>
      <p>
        Manage student roster CSV imports, role allowlists, feature flags, AI Tutor kill
        switch, and audited DPDP moderation actions.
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
        <p className="eyebrow">STUDENT ROSTER IMPORT</p>
        <h2>Import Roster CSV</h2>
        <form onSubmit={handleImportRoster} className="table-list">
          <label className="field">
            CSV contents (`usn,name,email,section,branch,semester`)
            <textarea
              rows={4}
              className="mono"
              value={rosterCsv}
              onChange={(e) => setRosterCsv(e.target.value)}
            />
          </label>
          <button type="submit">Import roster CSV</button>
        </form>
      </section>

      <section className="card">
        <p className="eyebrow">FEATURE FLAGS &amp; AI TUTOR KILL SWITCH</p>
        <h2>Runtime Controls</h2>
        <div className="controls" style={{ marginBottom: 14 }}>
          <button
            type="button"
            className={killSwitchEnabled ? '' : 'secondary'}
            onClick={() => handleTutorKillSwitch(!killSwitchEnabled)}
          >
            {killSwitchEnabled
              ? 'Disable AI Tutor Kill Switch'
              : 'Enable AI Tutor Kill Switch'}
          </button>
        </div>

        <form onSubmit={handleSaveFlag} className="controls">
          <label className="field">
            Flag key
            <input
              type="text"
              required
              placeholder="e.g. doubt_hub_uploads"
              value={flagKey}
              onChange={(e) => setFlagKey(e.target.value)}
            />
          </label>
          <label className="checkbox-row">
            <input
              type="checkbox"
              checked={flagEnabled}
              onChange={(e) => setFlagEnabled(e.target.checked)}
            />
            <span>Enabled</span>
          </label>
          <button type="submit">Set flag</button>
        </form>

        {Object.keys(flags).length > 0 && (
          <div className="topic-meta" style={{ marginTop: 12 }}>
            {Object.entries(flags).map(([k, v]) => (
              <span key={k} className={`badge ${v ? 'success' : 'neutral'}`}>
                {k}: {v ? 'ON' : 'OFF'}
              </span>
            ))}
          </div>
        )}
      </section>

      <section className="card">
        <p className="eyebrow">ROLE ALLOWLIST</p>
        <h2>Faculty, TA &amp; Admin Allowlist</h2>
        <p style={{ fontSize: 13, marginTop: 4 }}>
          <strong>TA (Teaching Assistant):</strong> verifies Doubt Hub replies and moderates
          flagged posts. <strong>Faculty:</strong> manages questions, insights, coursework,
          and pre-lab readiness. <strong>Admin:</strong> full course governance.
        </p>
        <form onSubmit={handleAddAllowlist} className="controls">
          <label className="field" style={{ flex: 1 }}>
            RVCE email
            <input
              type="email"
              required
              placeholder="ta.name@rvce.edu.in"
              value={allowEmail}
              onChange={(e) => setAllowEmail(e.target.value)}
            />
          </label>
          <label className="field">
            Role
            <select
              value={allowRole}
              onChange={(e) =>
                setAllowRole(e.target.value as 'ta' | 'faculty' | 'admin')
              }
            >
              <option value="ta">TA (Teaching Assistant)</option>
              <option value="faculty">Faculty</option>
              <option value="admin">Admin</option>
            </select>
          </label>
          {allowRole === 'faculty' && <label className="field">Sections (comma separated)
            <input required value={sections} onChange={e => setSections(e.target.value)} />
          </label>}
          <button type="submit">Add allowlist entry</button>
        </form>

        {Object.keys(allowlist).length > 0 && (
          <div className="table-list" style={{ marginTop: 12 }}>
            {Object.entries(allowlist).map(([email, role]) => {
              const isSelf =
                session?.email.trim().toLowerCase() === email.trim().toLowerCase();
              return (
                <div key={email} className="topic-item" style={{ padding: 10 }}>
                  <div className="controls" style={{ justifyContent: 'space-between' }}>
                    <code>{email}</code>
                    <div className="controls" style={{ gap: 8 }}>
                      <span className="badge">{role}</span>
                      <button
                        type="button"
                        className="ghost"
                        disabled={isSelf}
                        title={
                          isSelf
                            ? 'Cannot remove your own active admin entry'
                            : `Remove ${email} from allowlist`
                        }
                        onClick={() => void handleRemoveAllowlist(email)}
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <section className="card">
        <p className="eyebrow">AUDITED MODERATION &amp; ACCOUNT CONTROL</p>
        <h2>Anonymous Reveal &amp; User Deactivation</h2>
        <form onSubmit={handleRevealAuthor} className="table-list">
          <div className="controls">
            <label className="field">
              Target type
              <select
                value={revealType}
                onChange={(e) =>
                  setRevealType(e.target.value as 'thread' | 'post')
                }
              >
                <option value="thread">Thread</option>
                <option value="post">Post</option>
              </select>
            </label>
            <label className="field" style={{ flex: 1 }}>
              Thread or Post ID
              <input
                type="text"
                required
                value={revealId}
                onChange={(e) => setRevealId(e.target.value)}
              />
            </label>
          </div>
          <label className="field">
            Written audit reason
            <input
              type="text"
              required
              placeholder="Document incident reason for audit log..."
              value={revealReason}
              onChange={(e) => setRevealReason(e.target.value)}
            />
          </label>
          <button type="submit" className="secondary">
            Reveal anonymous author (audited)
          </button>
        </form>

        {revealedInfo && (
          <div className="notice warn" role="status" style={{ marginTop: 12 }}>
            <p>
              <strong>Revealed Author:</strong> {revealedInfo}
            </p>
          </div>
        )}

        <form onSubmit={handleDeactivateUser} className="controls" style={{ marginTop: 16 }}>
          <label className="field" style={{ flex: 1 }}>
            User ID to deactivate
            <input
              type="text"
              required
              value={deactivateUserId}
              onChange={(e) => setDeactivateUserId(e.target.value)}
            />
          </label>
          <button type="submit" className="secondary">
            Deactivate user
          </button>
        </form>
      </section>

      <section className="card">
        <div className="controls" style={{ justifyContent: 'space-between', marginBottom: 10 }}>
          <div>
            <p className="eyebrow">AUDIT LOG</p>
            <h2 style={{ margin: 0 }}>Recent Admin &amp; Moderation Events</h2>
          </div>
          <button type="button" className="secondary" onClick={refreshAdminData}>
            Refresh log
          </button>
        </div>

        {auditEntries.length === 0 ? (
          <p style={{ margin: 0, fontSize: 14 }}>No audit entries recorded yet.</p>
        ) : (
          <div className="table-list">
            {auditEntries.slice(0, 25).map((entry) => (
              <div key={entry.id} className="topic-item" style={{ padding: 10 }}>
                <div className="controls" style={{ justifyContent: 'space-between' }}>
                  <span className="badge">{entry.action}</span>
                  <small>{new Date(entry.created_at).toLocaleString()}</small>
                </div>
                <p style={{ margin: '6px 0 0', fontSize: 13 }}>
                  Actor: <code>{entry.actor_id}</code> · Target:{' '}
                  <code>
                    {entry.target_type}:{entry.target_id}
                  </code>
                </p>
              </div>
            ))}
          </div>
        )}
      </section>
    </>
  );
}
