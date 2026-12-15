let csrfToken: string | null = null;

export function setCsrfToken(token: string | null): void {
  csrfToken = token;
}

export function getCsrfToken(): string | null {
  return csrfToken;
}

export async function apiFetch(
  input: string,
  init: RequestInit = {},
): Promise<Response> {
  const method = (init.method ?? 'GET').toUpperCase();
  const headers = new Headers(init.headers);

  if (
    csrfToken &&
    method !== 'GET' &&
    method !== 'HEAD' &&
    method !== 'OPTIONS' &&
    !headers.has('X-CSRF-Token')
  ) {
    headers.set('X-CSRF-Token', csrfToken);
  }

  return fetch(input, {
    ...init,
    credentials: 'include',
    headers,
  });
}

export async function readApiError(
  response: Response,
  fallback: string,
): Promise<string> {
  try {
    const ct = response.headers.get('content-type') ?? '';
    if (ct.includes('application/json')) {
      const payload = (await response.json()) as {
        detail?: string | Array<{ msg?: string; loc?: Array<string | number> }>;
        reason?: string;
        message?: string;
      };
      if (typeof payload.detail === 'string' && payload.detail.trim()) {
        return payload.detail;
      }
      if (Array.isArray(payload.detail) && payload.detail.length > 0) {
        const formatted = payload.detail
          .map((item) => item?.msg)
          .filter((msg): msg is string => Boolean(msg))
          .join('; ');
        if (formatted) return formatted;
      }
      return payload.reason ?? payload.message ?? fallback;
    }
  } catch {
    // Ignore JSON parse errors on non-JSON responses.
  }
  return fallback;
}
