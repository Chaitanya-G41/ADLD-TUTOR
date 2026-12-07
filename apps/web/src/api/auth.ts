import type { AuthSession, UserRole } from '../types/domain';

const SESSION_KEY = 'adld_preview_session_v1';

export function isValidRvceEmail(email: string): boolean {
  return /^[a-zA-Z0-9._%+-]+@rvce\.edu\.in$/i.test(email.trim());
}

export async function fetchSession(): Promise<AuthSession | null> {
  try {
    const response = await fetch('/api/auth/session', { credentials: 'include' });
    if (response.ok) {
      return (await response.json()) as AuthSession;
    }
  } catch {
    // Backend auth endpoints are pending implementation on Chaitanya's track.
  }

  const raw = sessionStorage.getItem(SESSION_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as AuthSession;
  } catch {
    return null;
  }
}

export async function signInWithGoogleStub(params: {
  email: string;
  name: string;
  role: UserRole;
  dpdpAccepted: boolean;
}): Promise<{ session?: AuthSession; error?: string }> {
  const email = params.email.trim().toLowerCase();
  if (!params.dpdpAccepted) {
    return { error: 'Please review and accept the DPDP data processing notice to continue.' };
  }
  if (!isValidRvceEmail(email)) {
    return { error: 'Only verified @rvce.edu.in Google Workspace accounts are permitted.' };
  }

  try {
    const response = await fetch('/api/auth/google', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, dpdpAccepted: params.dpdpAccepted }),
    });
    if (response.ok) {
      return { session: (await response.json()) as AuthSession };
    }
  } catch {
    // Fall back to local UI preview session when API auth is not wired yet.
  }

  const session: AuthSession = {
    userId: `preview-${email}`,
    email,
    name: params.name.trim() || email.split('@')[0],
    role: params.role,
    section: params.role === 'student' ? null : 'Faculty',
    dpdpConsentedAt: new Date().toISOString(),
    mode: 'local-preview',
  };
  sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
  return { session };
}

export async function completeOnboarding(
  current: AuthSession,
  section: string,
): Promise<AuthSession> {
  try {
    const response = await fetch('/api/auth/onboarding', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ section }),
    });
    if (response.ok) {
      return (await response.json()) as AuthSession;
    }
  } catch {
    // Fall back to local preview update.
  }

  const updated: AuthSession = { ...current, section };
  sessionStorage.setItem(SESSION_KEY, JSON.stringify(updated));
  return updated;
}

export async function signOut(): Promise<void> {
  try {
    await fetch('/api/auth/logout', { method: 'POST', credentials: 'include' });
  } catch {
    // Ignore when running UI preview without auth API.
  }
  sessionStorage.removeItem(SESSION_KEY);
}
