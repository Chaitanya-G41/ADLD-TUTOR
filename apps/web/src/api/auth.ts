import type { AuthSession, UserRole } from '../types/domain';
import { apiFetch, apiFetchWithRetry, readApiError, setCsrfToken } from './http';

interface BackendMeResponse {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  section: string | null;
  totp_verified: boolean;
  csrf_token: string;
}

interface BackendAuthResponse {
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

function mapAuthPayload(payload: BackendAuthResponse): {
  session: AuthSession;
  setupKey?: string;
} {
  setCsrfToken(payload.csrf_token);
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

export async function fetchAuthReadiness(): Promise<AuthReadiness> {
  try {
    const response = await apiFetchWithRetry(
      '/readiness',
      {},
      { attempts: 2, timeoutMs: 18000, retryDelayMs: 2000 },
    );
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

export async function requestEmailOtp(params: {
  email: string;
  purpose: 'register' | 'reset';
}): Promise<{ ok: boolean; delivery?: 'smtp' | 'console'; error?: string }> {
  const email = params.email.trim().toLowerCase();
  if (!isValidRvceEmail(email)) {
    return { ok: false, error: 'Only @rvce.edu.in email addresses are allowed.' };
  }
  try {
    const response = await apiFetchWithRetry('/api/auth/otp/request', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, purpose: params.purpose }),
    });
    const ct = response.headers.get('content-type') ?? '';
    if (!response.ok || !ct.includes('application/json')) {
      return {
        ok: false,
        error: await readApiError(response, `Could not send verification OTP (HTTP ${response.status}).`),
      };
    }
    const data = (await response.json()) as { delivery?: 'smtp' | 'console' };
    return { ok: true, delivery: data.delivery ?? 'smtp' };
  } catch {
    return { ok: false, error: 'Server is waking up or unreachable. Please try again in a few seconds.' };
  }
}

export async function registerWithEmailOtp(params: {
  email: string;
  name: string;
  otp: string;
  password: string;
  dpdpAccepted: boolean;
}): Promise<{ session?: AuthSession; setupKey?: string; error?: string }> {
  const email = params.email.trim().toLowerCase();
  if (!isValidRvceEmail(email)) {
    return { error: 'Only @rvce.edu.in email addresses are allowed.' };
  }
  if (!params.name.trim()) {
    return { error: 'Enter your full name.' };
  }
  if (!/^\d{6}$/.test(params.otp.trim())) {
    return { error: 'Enter the 6-digit verification OTP sent to your RVCE email.' };
  }
  if (params.password.length < 8) {
    return { error: 'Password must be at least 8 characters long.' };
  }
  if (!params.dpdpAccepted) {
    return { error: 'Please acknowledge the DPDP Act 2023 consent notice before creating your account.' };
  }
  try {
    const response = await apiFetchWithRetry('/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email,
        name: params.name.trim(),
        otp: params.otp.trim(),
        password: params.password,
        dpdp_accepted: params.dpdpAccepted,
      }),
    });
    const ct = response.headers.get('content-type') ?? '';
    if (!response.ok || !ct.includes('application/json')) {
      return {
        error: await readApiError(response, `Registration failed (HTTP ${response.status}).`),
      };
    }
    return mapAuthPayload((await response.json()) as BackendAuthResponse);
  } catch {
    return { error: 'Server is waking up or unreachable. Please wait a moment and try again.' };
  }
}

export async function signInWithPassword(params: {
  email: string;
  password: string;
  dpdpAccepted: boolean;
}): Promise<{ session?: AuthSession; setupKey?: string; error?: string }> {
  const email = params.email.trim().toLowerCase();
  if (!isValidRvceEmail(email)) {
    return { error: 'Only @rvce.edu.in email addresses are allowed.' };
  }
  if (!params.password) {
    return { error: 'Enter your password.' };
  }
  try {
    const response = await apiFetchWithRetry('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email,
        password: params.password,
        dpdp_accepted: params.dpdpAccepted,
      }),
    });
    const ct = response.headers.get('content-type') ?? '';
    if (!response.ok || !ct.includes('application/json')) {
      return {
        error: await readApiError(response, `Sign in failed (HTTP ${response.status}).`),
      };
    }
    return mapAuthPayload((await response.json()) as BackendAuthResponse);
  } catch {
    return { error: 'Server is waking up or unreachable. Please wait a moment and try again.' };
  }
}

export async function resetPasswordWithOtp(params: {
  email: string;
  otp: string;
  newPassword: string;
}): Promise<{ session?: AuthSession; setupKey?: string; error?: string }> {
  const email = params.email.trim().toLowerCase();
  if (!isValidRvceEmail(email)) {
    return { error: 'Only @rvce.edu.in email addresses are allowed.' };
  }
  if (!/^\d{6}$/.test(params.otp.trim())) {
    return { error: 'Enter the 6-digit password reset OTP.' };
  }
  if (params.newPassword.length < 8) {
    return { error: 'New password must be at least 8 characters long.' };
  }
  try {
    const response = await apiFetchWithRetry('/api/auth/password/reset', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email,
        otp: params.otp.trim(),
        new_password: params.newPassword,
      }),
    });
    const ct = response.headers.get('content-type') ?? '';
    if (!response.ok || !ct.includes('application/json')) {
      return {
        error: await readApiError(response, `Password reset failed (HTTP ${response.status}).`),
      };
    }
    return mapAuthPayload((await response.json()) as BackendAuthResponse);
  } catch {
    return { error: 'Server is waking up or unreachable. Please wait a moment and try again.' };
  }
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
