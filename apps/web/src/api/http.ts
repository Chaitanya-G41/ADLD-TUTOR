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

function createTimeoutController(timeoutMs: number, externalSignal?: AbortSignal | null): {
  signal: AbortSignal;
  cleanup: () => void;
} {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  const onExternalAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort();
    } else {
      externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }
  }
  return {
    signal: controller.signal,
    cleanup: () => {
      window.clearTimeout(timer);
      externalSignal?.removeEventListener('abort', onExternalAbort);
    },
  };
}

export async function apiFetchWithRetry(
  input: string,
  init: RequestInit = {},
  options: {
    attempts?: number;
    timeoutMs?: number;
    retryDelayMs?: number;
    onRetry?: (attempt: number) => void;
  } = {},
): Promise<Response> {
  const attempts = options.attempts ?? 3;
  const timeoutMs = options.timeoutMs ?? 24000;
  const retryDelayMs = options.retryDelayMs ?? 2500;
  let lastError: unknown;

  for (let attempt = 1; attempt <= attempts; attempt++) {
    const { signal, cleanup } = createTimeoutController(timeoutMs, init.signal);
    try {
      const response = await apiFetch(input, { ...init, signal });
      cleanup();
      const isGatewayColdStart =
        response.status === 502 || response.status === 503 || response.status === 504;
      if (!isGatewayColdStart || attempt === attempts) {
        return response;
      }
    } catch (err) {
      cleanup();
      lastError = err;
      if (init.signal?.aborted || attempt === attempts) {
        throw err;
      }
    }
    options.onRetry?.(attempt);
    await new Promise((resolve) => window.setTimeout(resolve, retryDelayMs));
  }

  throw lastError instanceof Error ? lastError : new Error('Request failed');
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
      if (payload.reason || payload.message) {
        return payload.reason ?? payload.message ?? fallback;
      }
    }
  } catch {
    // Ignore JSON parse errors on non-JSON responses.
  }
  if (response.status === 502 || response.status === 503 || response.status === 504) {
    return 'Server is waking up. Please wait a few seconds and try again.';
  }
  return fallback;
}
