import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  fetchAuthReadiness,
  signInWithGoogleToken,
  verifyAdminTotp,
  type AuthReadiness,
} from '../api/auth';
import type { AuthSession } from '../types/domain';

interface LoginPageProps {
  onSignedIn: (session: AuthSession) => void;
}

export function LoginPage({ onSignedIn }: LoginPageProps) {
  const navigate = useNavigate();
  const googleBtnRef = useRef<HTMLDivElement>(null);
  const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID?.trim() ?? '';

  const [readiness, setReadiness] = useState<AuthReadiness | null>(null);
  const [dpdpAccepted, setDpdpAccepted] = useState(false);
  const dpdpRef = useRef(dpdpAccepted);
  dpdpRef.current = dpdpAccepted;

  const [manualIdToken, setManualIdToken] = useState('');
  const [showTokenForm, setShowTokenForm] = useState(false);
  const [pendingAdminSession, setPendingAdminSession] =
    useState<AuthSession | null>(null);
  const [setupKey, setSetupKey] = useState<string>();
  const [totpCode, setTotpCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [gsiReady, setGsiReady] = useState(false);
  const [gsiError, setGsiError] = useState<string | null>(null);

  useEffect(() => {
    fetchAuthReadiness().then(setReadiness);
  }, []);

  function routeAfterSignIn(session: AuthSession) {
    onSignedIn(session);
    if (session.needsOnboarding) {
      navigate('/onboarding');
    } else if (session.role === 'faculty' || session.role === 'admin') {
      navigate('/faculty');
    } else {
      navigate('/');
    }
  }

  async function processGoogleCredential(idToken: string) {
    setError(null);
    setSubmitting(true);
    const result = await signInWithGoogleToken({
      idToken,
      dpdpAccepted: dpdpRef.current,
    });
    setSubmitting(false);

    if (result.error || !result.session) {
      setError(result.error ?? 'Google sign-in failed.');
      return;
    }

    if (result.session.needsTotp) {
      setSetupKey(result.setupKey);
      setPendingAdminSession(result.session);
      onSignedIn(result.session);
      return;
    }

    routeAfterSignIn(result.session);
  }

  useEffect(() => {
    if (!clientId || !googleBtnRef.current) return;

    function initButton() {
      const api = window.google?.accounts?.id;
      if (!api || !googleBtnRef.current) return false;
      api.initialize({
        client_id: clientId,
        hosted_domain: 'rvce.edu.in',
        callback: (res) => {
          if (res.credential) {
            processGoogleCredential(res.credential);
          } else {
            setError('Google did not return an ID token.');
          }
        },
      });
      googleBtnRef.current.innerHTML = '';
      api.renderButton(googleBtnRef.current, {
        theme: 'outline',
        size: 'large',
        text: 'signin_with',
        width: 320,
      });
      setGsiReady(true);
      return true;
    }

    if (initButton()) return;

    const handleScriptError = () => {
      setGsiError(
        'Could not load Google Sign-In script (accounts.google.com/gsi/client). Check network access or disable script blockers.',
      );
    };

    const existingScript = document.querySelector<HTMLScriptElement>(
      'script[data-gis-client="true"]',
    );
    if (existingScript) {
      const handleLoad = () => initButton();
      existingScript.addEventListener('load', handleLoad);
      existingScript.addEventListener('error', handleScriptError);
      return () => {
        existingScript.removeEventListener('load', handleLoad);
        existingScript.removeEventListener('error', handleScriptError);
      };
    }

    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.dataset.gisClient = 'true';
    script.onload = () => initButton();
    script.onerror = handleScriptError;
    document.head.appendChild(script);
  }, [clientId]);

  async function handleManualTokenSubmit(event: FormEvent) {
    event.preventDefault();
    await processGoogleCredential(manualIdToken);
  }

  async function handleTotpSubmit(event: FormEvent) {
    event.preventDefault();
    if (!pendingAdminSession) return;
    setError(null);
    setSubmitting(true);
    const res = await verifyAdminTotp(totpCode, pendingAdminSession);
    setSubmitting(false);
    if (res.error || !res.session) {
      setError(res.error ?? 'TOTP verification failed.');
      return;
    }
    routeAfterSignIn(res.session);
  }

  if (pendingAdminSession) {
    return (
      <div className="auth-card">
        <p className="eyebrow">ADMIN 2FA VERIFICATION</p>
        <h1>Verify Authenticator Code</h1>
        <p>
          Admin account <strong>{pendingAdminSession.email}</strong> requires a 6-digit
          TOTP code before accessing admin or faculty operations.
          {setupKey && (
            <span style={{ display: 'block', overflowWrap: 'anywhere' }}>
              Add a time-based account in your authenticator using this private setup key.
              Enter the generated code below. <code>{setupKey}</code>
            </span>
          )}
        </p>

        <section className="card">
          <form onSubmit={handleTotpSubmit} className="table-list">
            <label className="field">
              6-Digit TOTP Code
              <input
                type="text"
                inputMode="numeric"
                pattern="\d{6}"
                maxLength={6}
                required
                className="mono"
                placeholder="123456"
                value={totpCode}
                onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, ''))}
              />
            </label>

            {error && (
              <div className="notice danger" role="alert">
                <p>{error}</p>
              </div>
            )}

            <button type="submit" disabled={submitting}>
              {submitting ? 'Verifying...' : 'Verify TOTP & Continue'}
            </button>
          </form>
        </section>
      </div>
    );
  }

  const missingGoogleClient =
    !clientId || (readiness?.missingConfig.includes('GOOGLE_CLIENT_ID') ?? false);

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
            <strong>DPDP Act 2023 Notice:</strong> We store only your RVCE email, name,
            class section, and CS234AI learning activity. Faculty see named analytics for
            their own sections; anonymous Doubt Hub identities are hidden from peers and
            faculty analytics and revealed only to admins via audited review.
          </p>
        </div>

        <label className="checkbox-row" style={{ marginBottom: 16 }}>
          <input
            type="checkbox"
            checked={dpdpAccepted}
            onChange={(e) => setDpdpAccepted(e.target.checked)}
          />
          <span>
            I acknowledge the DPDP notice and consent to processing my{' '}
            <code>@rvce.edu.in</code> coursework records.
          </span>
        </label>

        {clientId ? (
          <div className="table-list">
            {!dpdpAccepted && (
              <p style={{ fontSize: 13, margin: 0 }}>
                Check the DPDP consent box above before clicking Sign in with Google.
              </p>
            )}
            <div
              ref={googleBtnRef}
              aria-disabled={!dpdpAccepted || submitting}
              style={
                !dpdpAccepted || submitting
                  ? { opacity: 0.55, pointerEvents: 'none' }
                  : undefined
              }
            />
            {submitting && (
              <p role="status" style={{ fontSize: 13, margin: 0 }}>
                Verifying your RVCE Google Workspace session...
              </p>
            )}
            {!gsiReady && !gsiError && (
              <p style={{ fontSize: 13, margin: 0 }}>
                Loading Google Sign-In button...
              </p>
            )}
            {gsiError && (
              <div className="notice warn" role="status">
                <p>{gsiError}</p>
              </div>
            )}
          </div>
        ) : (
          <div className="notice warn" role="status">
            <p>
              <strong>Google OAuth Client ID not configured:</strong> Set{' '}
              <code>VITE_GOOGLE_CLIENT_ID</code> in <code>apps/web/.env</code> and{' '}
              <code>GOOGLE_CLIENT_ID</code> in the backend environment to enable the
              interactive Google Sign-In button.
            </p>
          </div>
        )}

        {readiness && !readiness.backendReachable && (
          <div className="notice danger" role="alert">
            <p>
              Auth backend is unreachable. Start FastAPI with{' '}
              <code>python -m uvicorn main:app --app-dir apps/api --reload</code>.
            </p>
          </div>
        )}

        {missingGoogleClient && (
          <div style={{ marginTop: 14 }}>
            <button
              type="button"
              className="secondary"
              onClick={() => setShowTokenForm((prev) => !prev)}
            >
              {showTokenForm
                ? 'Hide direct ID token verification'
                : 'Verify a Google ID token against /api/auth/google'}
            </button>
          </div>
        )}

        {showTokenForm && (
          <form
            onSubmit={handleManualTokenSubmit}
            className="table-list"
            style={{ marginTop: 14 }}
          >
            <label className="field">
              Google ID Token (JWT verified server-side at POST /api/auth/google)
              <textarea
                rows={3}
                className="mono"
                required
                placeholder="Paste verified Google ID token..."
                value={manualIdToken}
                onChange={(e) => setManualIdToken(e.target.value)}
              />
            </label>
            <button type="submit" disabled={submitting}>
              {submitting ? 'Verifying token...' : 'Sign in with ID token'}
            </button>
          </form>
        )}

        {error && (
          <div className="notice danger" role="alert" style={{ marginTop: 14 }}>
            <p>{error}</p>
          </div>
        )}
      </section>
    </div>
  );
}
