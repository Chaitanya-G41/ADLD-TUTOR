import type { AuthSession, UserRole } from '../types/domain';
import { apiFetch, readApiError, setCsrfToken } from './http';

const DPDP_POLICY_VERSION = 'dpdp-2026-v1';

interface BackendMeResponse {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  section: string | null;
  totp_verified: boolean;
  csrf_token: string;
}

interface BackendGoogleResponse {
  totp_setup_key?: string;
  user: {
    id: string;
    email: string;
    name: string;
    role: UserRole;
    section: string | null;
    needs_onboarding: boolean;
    needs_totp: boolean;
  };
  csrf_token: string;
}

export interface AuthReadiness {
  ready: boolean;
  missingConfig: string[];
  backendReachable: boolean;
}

export function isValidRvceEmail(email: string): boolean {
  return /^[a-zA-Z0-9._%+-]+@rvce\.edu\.in$/i.test(email.trim());
}

export async function fetchAuthReadiness(): Promise<AuthReadiness> {
  try {
    const response = await fetch('/readiness', { credentials: 'include' });
    const ct = response.headers.get('content-type') ?? '';
    if (!ct.includes('application/json')) {
      return { ready: false, missingConfig: ['API_PROXY'], backendReachable: false };
    }
    const data = (await response.json()) as {
      ready?: boolean;
      missing_config?: string[];
    };
    return {
      ready: Boolean(data.ready),
      missingConfig: data.missing_config ?? [],
      backendReachable: true,
    };
  } catch {
    return { ready: false, missingConfig: ['API_SERVER'], backendReachable: false };
  }
}

export async function fetchSession(): Promise<AuthSession | null> {
  try {
    const response = await apiFetch('/api/auth/me');
    const ct = response.headers.get('content-type') ?? '';
    if (!response.ok || !ct.includes('application/json')) {
      setCsrfToken(null);
      return null;
    }
    const me = (await response.json()) as BackendMeResponse;
    setCsrfToken(me.csrf_token);
    return {
      userId: me.id,
      email: me.email,
      name: me.name,
      role: me.role,
      section: me.section,
      needsOnboarding: me.role === 'student' && me.section === null,
      needsTotp: me.role === 'admin' && !me.totp_verified,
      totpVerified: me.totp_verified,
    };
  } catch {
    setCsrfToken(null);
    return null;
  }
}

export async function signInWithGoogleToken(params: {
  idToken: string;
  dpdpAccepted: boolean;
}): Promise<{ session?: AuthSession; setupKey?: string; error?: string }> {
  if (!params.dpdpAccepted) {
    return {
      error: 'Please acknowledge the DPDP Act 2023 consent notice before signing in.',
    };
  }
  const token = params.idToken.trim();
  if (!token) {
    return { error: 'A valid Google Sign-In ID token is required.' };
  }

  let response: Response;
  try {
    response = await apiFetch('/api/auth/google', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id_token: token }),
    });
  } catch {
    return {
      error:
        'Could not reach the authentication server (/api/auth/google). Ensure FastAPI is running on port 8000.',
    };
  }

  const ct = response.headers.get('content-type') ?? '';
  if (!response.ok || !ct.includes('application/json')) {
    const message = await readApiError(
      response,
      `Google sign-in failed (HTTP ${response.status}).`,
    );
    return { error: message };
  }

  const payload = (await response.json()) as BackendGoogleResponse;
  setCsrfToken(payload.csrf_token);

  // Record DPDP consent immediately using the newly issued session + CSRF token.
  try {
    const consentRes = await apiFetch('/api/auth/consent', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ policy_version: DPDP_POLICY_VERSION }),
    });
    if (!consentRes.ok) {
      return {
        error: await readApiError(consentRes, 'Failed to record DPDP consent on server.'),
      };
    }
  } catch {
    return { error: 'Signed in, but could not record DPDP consent on the server.' };
  }

  return {
    setupKey: payload.totp_setup_key,
    session: {
      userId: payload.user.id,
      email: payload.user.email,
      name: payload.user.name,
      role: payload.user.role,
      section: payload.user.section,
      needsOnboarding: payload.user.needs_onboarding,
      needsTotp: payload.user.needs_totp,
      totpVerified: !payload.user.needs_totp,
    },
  };
}

export async function verifyAdminTotp(
  code: string,
  current: AuthSession,
): Promise<{ session?: AuthSession; error?: string }> {
  const clean = code.trim();
  if (!/^\d{6}$/.test(clean)) {
    return { error: 'Enter the 6-digit TOTP authenticator code.' };
  }

  try {
    const response = await apiFetch('/api/auth/admin/totp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: clean }),
    });
    if (!response.ok) {
      return { error: await readApiError(response, 'Invalid TOTP verification code.') };
    }
    return {
      session: {
        ...current,
        needsTotp: false,
        totpVerified: true,
      },
    };
  } catch {
    return { error: 'Could not reach TOTP verification endpoint.' };
  }
}

export async function completeOnboarding(
  current: AuthSession,
  section: string,
): Promise<{ session?: AuthSession; error?: string }> {
  const clean = section.trim();
  if (!clean) {
    return { error: 'Please select or enter your CS234AI class section.' };
  }

  try {
    const response = await apiFetch('/api/auth/onboarding', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ section: clean }),
    });
    if (!response.ok) {
      return {
        error: await readApiError(
          response,
          `Could not save section (HTTP ${response.status}).`,
        ),
      };
    }
    const data = (await response.json()) as { section: string };
    return {
      session: {
        ...current,
        section: data.section,
        needsOnboarding: false,
      },
    };
  } catch {
    return { error: 'Could not reach /api/auth/onboarding on the backend.' };
  }
}

export async function signOut(): Promise<void> {
  try {
    await apiFetch('/api/auth/logout', { method: 'POST' });
  } catch {
    // Ignore network errors during sign-out cleanup.
  }
  setCsrfToken(null);
}
