import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  fetchAuthReadiness,
  registerWithEmailOtp,
  requestEmailOtp,
  resetPasswordWithOtp,
  signInWithPassword,
  verifyAdminTotp,
  type AuthReadiness,
} from '../api/auth';
import type { AuthSession } from '../types/domain';

interface LoginPageProps {
  onSignedIn: (session: AuthSession) => void;
}

type AuthMode = 'login' | 'register' | 'reset';

export function LoginPage({ onSignedIn }: LoginPageProps) {
  const navigate = useNavigate();

  const [readiness, setReadiness] = useState<AuthReadiness | null>(null);
  const [mode, setMode] = useState<AuthMode>('login');

  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [otp, setOtp] = useState('');
  const [otpSentInfo, setOtpSentInfo] = useState<string | null>(null);
  const [dpdpAccepted, setDpdpAccepted] = useState(false);

  const [pendingAdminSession, setPendingAdminSession] =
    useState<AuthSession | null>(null);
  const [setupKey, setSetupKey] = useState<string>();
  const [totpCode, setTotpCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [sendingOtp, setSendingOtp] = useState(false);
  const [wakingSlow, setWakingSlow] = useState(false);
  const [checkingServer, setCheckingServer] = useState(false);

  useEffect(() => {
    let cancelled = false;
    let retryTimer: number | undefined;

    async function checkReadiness() {
      const res = await fetchAuthReadiness();
      if (cancelled) return;
      setReadiness(res);
      if (!res.backendReachable) {
        retryTimer = window.setTimeout(() => {
          void checkReadiness();
        }, 4000);
      }
    }

    void checkReadiness();
    return () => {
      cancelled = true;
      if (retryTimer !== undefined) window.clearTimeout(retryTimer);
    };
  }, []);

  useEffect(() => {
    if (!submitting && !sendingOtp) {
      setWakingSlow(false);
      return;
    }
    const timer = window.setTimeout(() => setWakingSlow(true), 4000);
    return () => window.clearTimeout(timer);
  }, [submitting, sendingOtp]);

  async function handleManualRetryReadiness() {
    setCheckingServer(true);
    const res = await fetchAuthReadiness();
    setReadiness(res);
    setCheckingServer(false);
  }

  function switchMode(next: AuthMode) {
    setMode(next);
    setError(null);
    setOtp('');
    setPassword('');
    setConfirmPassword('');
    setOtpSentInfo(null);
  }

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

  async function handleSendOtp() {
    setError(null);
    setOtpSentInfo(null);
    setSendingOtp(true);
    const res = await requestEmailOtp({
      email,
      purpose: mode === 'reset' ? 'reset' : 'register',
    });
    setSendingOtp(false);
    if (!res.ok) {
      setError(res.error ?? 'Could not send verification OTP.');
      return;
    }
    setOtpSentInfo(
      res.delivery === 'console'
        ? `6-digit OTP generated for ${email.trim().toLowerCase()}. Because SMTP is not configured locally, check your backend server terminal for the code.`
        : `6-digit verification OTP sent to ${email.trim().toLowerCase()}. Check your RVCE inbox (expires in 10 minutes).`,
    );
  }

  async function handleLoginSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setSubmitting(true);
    const result = await signInWithPassword({
      email,
      password,
      dpdpAccepted,
    });
    setSubmitting(false);
    if (result.error || !result.session) {
      setError(result.error ?? 'Sign in failed.');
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

  async function handleRegisterSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setSubmitting(true);
    const result = await registerWithEmailOtp({
      email,
      name,
      otp,
      password,
      dpdpAccepted,
    });
    setSubmitting(false);
    if (result.error || !result.session) {
      setError(result.error ?? 'Registration failed.');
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

  async function handleResetSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setSubmitting(true);
    const result = await resetPasswordWithOtp({
      email,
      otp,
      newPassword: password,
    });
    setSubmitting(false);
    if (result.error || !result.session) {
      setError(result.error ?? 'Password reset failed.');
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

  return (
    <div className="auth-card">
      <p className="eyebrow">RVCE CS234AI ACCOUNT SIGN-IN</p>
      <h1>
        {mode === 'login'
          ? 'Sign in to ADLD Tutor'
          : mode === 'register'
            ? 'Verify RVCE Email & Set Password'
            : 'Reset Password with Email OTP'}
      </h1>
      <p>
        Access is restricted to verified <code>@rvce.edu.in</code> accounts for CS234AI
        students, TAs, faculty, and administrators.
      </p>

      <section className="card">
        <div
          className="controls auth-tabs"
          role="tablist"
          aria-label="Account sign-in options"
          style={{ marginBottom: 16, gap: 8 }}
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'login'}
            className={mode === 'login' ? '' : 'secondary'}
            onClick={() => switchMode('login')}
          >
            Sign in
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'register'}
            className={mode === 'register' ? '' : 'secondary'}
            onClick={() => switchMode('register')}
          >
            First-time setup (Email OTP)
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'reset'}
            className={mode === 'reset' ? '' : 'ghost'}
            onClick={() => switchMode('reset')}
          >
            Reset password
          </button>
        </div>

        <div className="notice" style={{ marginBottom: 14 }}>
          <p>
            <strong>DPDP Act 2023 Notice:</strong> We store only your RVCE email, name,
            class section, and CS234AI learning activity. Faculty see named analytics for
            their own sections; anonymous Doubt Hub identities are hidden from peers and
            faculty analytics and revealed only to admins via audited review.
          </p>
        </div>

        {mode === 'login' && (
          <form onSubmit={handleLoginSubmit} className="table-list">
            <label className="field">
              RVCE Email (@rvce.edu.in)
              <input
                type="email"
                required
                autoComplete="email"
                placeholder="name.cd25@rvce.edu.in"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </label>

            <label className="field">
              Password
              <input
                type="password"
                required
                autoComplete="current-password"
                placeholder="Enter your password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </label>

            <button type="submit" disabled={submitting}>
              {submitting ? 'Signing in...' : 'Sign in'}
            </button>
          </form>
        )}

        {mode === 'register' && (
          <form onSubmit={handleRegisterSubmit} className="table-list">
            <div className="field">
              <label htmlFor="register-rvce-email">RVCE Email (@rvce.edu.in)</label>
              <div className="controls">
                <input
                  id="register-rvce-email"
                  type="email"
                  required
                  autoComplete="email"
                  placeholder="name.cd25@rvce.edu.in"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  style={{ flex: 1 }}
                />
                <button
                  type="button"
                  className="secondary"
                  disabled={sendingOtp || !email.trim()}
                  onClick={handleSendOtp}
                >
                  {sendingOtp ? 'Sending OTP...' : 'Send 6-digit OTP'}
                </button>
              </div>
            </div>

            {otpSentInfo && (
              <div className="notice success" role="status">
                <p>{otpSentInfo}</p>
              </div>
            )}

            {error && (
              <div className="notice danger" role="alert">
                <p>{error}</p>
              </div>
            )}

            <label className="field">
              Full Name
              <input
                type="text"
                required
                autoComplete="name"
                placeholder="Your full name"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </label>

            <label className="field">
              6-Digit Email OTP
              <input
                type="text"
                inputMode="numeric"
                pattern="\d{6}"
                maxLength={6}
                required
                className="mono"
                placeholder="Enter 6-digit OTP"
                value={otp}
                onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
              />
            </label>

            <label className="field">
              Create Password (minimum 8 characters)
              <input
                type="password"
                required
                minLength={8}
                autoComplete="new-password"
                placeholder="At least 8 characters"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </label>

            <label className="field">
              Confirm Password
              <input
                type="password"
                required
                minLength={8}
                autoComplete="new-password"
                placeholder="Re-enter password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
              />
            </label>

            <label className="checkbox-row">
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

            <button type="submit" disabled={submitting}>
              {submitting ? 'Verifying OTP & creating account...' : 'Verify OTP & Create Account'}
            </button>
          </form>
        )}

        {mode === 'reset' && (
          <form onSubmit={handleResetSubmit} className="table-list">
            <div className="field">
              <label htmlFor="reset-rvce-email">RVCE Email (@rvce.edu.in)</label>
              <div className="controls">
                <input
                  id="reset-rvce-email"
                  type="email"
                  required
                  autoComplete="email"
                  placeholder="name.cd25@rvce.edu.in"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  style={{ flex: 1 }}
                />
                <button
                  type="button"
                  className="secondary"
                  disabled={sendingOtp || !email.trim()}
                  onClick={handleSendOtp}
                >
                  {sendingOtp ? 'Sending OTP...' : 'Send reset OTP'}
                </button>
              </div>
            </div>

            {otpSentInfo && (
              <div className="notice success" role="status">
                <p>{otpSentInfo}</p>
              </div>
            )}

            {error && (
              <div className="notice danger" role="alert">
                <p>{error}</p>
              </div>
            )}

            <label className="field">
              6-Digit Reset OTP
              <input
                type="text"
                inputMode="numeric"
                pattern="\d{6}"
                maxLength={6}
                required
                className="mono"
                placeholder="Enter 6-digit OTP"
                value={otp}
                onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
              />
            </label>

            <label className="field">
              New Password (minimum 8 characters)
              <input
                type="password"
                required
                minLength={8}
                autoComplete="new-password"
                placeholder="At least 8 characters"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </label>

            <label className="field">
              Confirm New Password
              <input
                type="password"
                required
                minLength={8}
                autoComplete="new-password"
                placeholder="Re-enter new password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
              />
            </label>

            <button type="submit" disabled={submitting}>
              {submitting ? 'Resetting password...' : 'Verify OTP & Reset Password'}
            </button>
          </form>
        )}

        {wakingSlow && (
          <div className="notice" role="status" style={{ marginTop: 14 }}>
            <p>
              Waking up the authentication server — on first visit after inactivity this can take
              30–50 seconds. Please hold on...
            </p>
          </div>
        )}

        {readiness && !readiness.backendReachable && (
          <div className="notice warn" role="status" style={{ marginTop: 14 }}>
            <div className="controls" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
              <p style={{ margin: 0 }}>
                {window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'
                  ? 'Auth server is offline locally. Start the API on port 8000 — retrying automatically...'
                  : 'Waking up the authentication server (can take ~30–50s on first load). Retrying automatically...'}
              </p>
              <button
                type="button"
                className="secondary"
                disabled={checkingServer}
                onClick={handleManualRetryReadiness}
              >
                {checkingServer ? 'Checking...' : 'Retry now'}
              </button>
            </div>
          </div>
        )}

        {error && mode === 'login' && (
          <div className="notice danger" role="alert" style={{ marginTop: 14 }}>
            <p>{error}</p>
          </div>
        )}
      </section>
    </div>
  );
}
