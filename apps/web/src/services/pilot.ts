import type {
  AITutorReviewItem,
  PilotFeedbackNote,
  PilotMetricsData,
} from '../types/domain';
import { apiFetch, readApiError } from '../api/http';

export interface PilotMetricsResult {
  metrics: PilotMetricsData;
  status: 'api' | 'unavailable' | 'unauthenticated' | 'error';
  error: string | null;
}

export interface AITutorReviewsFetchResult {
  items: AITutorReviewItem[];
  fromBackend: boolean;
  status: 'api' | 'unavailable' | 'unauthenticated' | 'error';
  error: string | null;
}

export interface AITutorReviewSaveResult {
  ok: boolean;
  items: AITutorReviewItem[];
  error?: string;
}

export interface PilotFeedbackFetchResult {
  notes: PilotFeedbackNote[];
  status: 'api' | 'unavailable' | 'unauthenticated' | 'error';
  error: string | null;
}

export interface PilotFeedbackSaveResult {
  ok: boolean;
  notes: PilotFeedbackNote[];
  error?: string;
}

export function createEmptyPilotMetrics(): PilotMetricsData {
  return {
    source: 'empty',
    targetRange: '30–50 juniors',
    onboardedStudents: 0,
    activeUsers: 0,
    questionsAttempted: 0,
    practiceCompletionPercent: null,
    doubtsPosted: 0,
    doubtsResolved: 0,
    aiTutorQueries: 0,
    preLabCompleted: 0,
    labNotebookEntries: 0,
  };
}

export async function fetchPilotMetrics(): Promise<PilotMetricsResult> {
  try {
    const res = await apiFetch('/api/faculty/pilot-metrics');
    if (res.status === 401 || res.status === 403) {
      return {
        metrics: createEmptyPilotMetrics(),
        status: 'unauthenticated',
        error: 'Sign in with a faculty/admin RVCE account to view pilot metrics.',
      };
    }
    if (res.status === 404 || res.status === 501) {
      return {
        metrics: createEmptyPilotMetrics(),
        status: 'unavailable',
        error:
          'Pilot metrics endpoint (GET /api/faculty/pilot-metrics) is not yet deployed on apps/api.',
      };
    }
    const ct = res.headers.get('content-type') ?? '';
    if (res.ok && ct.includes('application/json')) {
      const data = (await res.json()) as PilotMetricsData;
      return { metrics: { ...data, source: 'api' }, status: 'api', error: null };
    }
    return {
      metrics: createEmptyPilotMetrics(),
      status: 'error',
      error: await readApiError(res, `Failed to load pilot metrics (${res.status}).`),
    };
  } catch (err) {
    return {
      metrics: createEmptyPilotMetrics(),
      status: 'error',
      error: err instanceof Error ? err.message : 'Unable to reach /api/faculty/pilot-metrics.',
    };
  }
}

export async function fetchAITutorReviews(): Promise<AITutorReviewsFetchResult> {
  try {
    const res = await apiFetch('/api/faculty/ai-review');
    if (res.status === 401 || res.status === 403) {
      return {
        items: [],
        fromBackend: false,
        status: 'unauthenticated',
        error: 'Sign in with a faculty RVCE account to review stored AI Tutor replies.',
      };
    }
    if (res.status === 404 || res.status === 501) {
      return {
        items: [],
        fromBackend: false,
        status: 'unavailable',
        error:
          'AI Tutor audit queue endpoint (GET /api/faculty/ai-review) is not yet deployed on apps/api.',
      };
    }
    const ct = res.headers.get('content-type') ?? '';
    if (res.ok && ct.includes('application/json')) {
      const data = (await res.json()) as
        | AITutorReviewItem[]
        | { items?: AITutorReviewItem[] };
      const items = Array.isArray(data) ? data : (data.items ?? []);
      return { items, fromBackend: true, status: 'api', error: null };
    }
    return {
      items: [],
      fromBackend: false,
      status: 'error',
      error: await readApiError(res, `Failed to load AI Tutor audit items (${res.status}).`),
    };
  } catch (err) {
    return {
      items: [],
      fromBackend: false,
      status: 'error',
      error: err instanceof Error ? err.message : 'Unable to reach /api/faculty/ai-review.',
    };
  }
}

export async function saveAITutorReview(
  record: AITutorReviewItem,
  currentItems: AITutorReviewItem[] = [],
): Promise<AITutorReviewSaveResult> {
  try {
    const res = await apiFetch(
      `/api/faculty/ai-review/${encodeURIComponent(record.responseId)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(record),
      },
    );
    if (res.status === 404 || res.status === 501) {
      return {
        ok: false,
        items: currentItems,
        error:
          'AI Tutor audit save endpoint (POST /api/faculty/ai-review/{id}) is not yet deployed on apps/api.',
      };
    }
    if (!res.ok) {
      return {
        ok: false,
        items: currentItems,
        error: await readApiError(res, `Failed to save AI review (${res.status}).`),
      };
    }
    const reloaded = await fetchAITutorReviews();
    return { ok: true, items: reloaded.items };
  } catch (err) {
    return {
      ok: false,
      items: currentItems,
      error: err instanceof Error ? err.message : 'Unable to reach /api/faculty/ai-review.',
    };
  }
}

export async function fetchPilotFeedbackNotes(): Promise<PilotFeedbackFetchResult> {
  try {
    const res = await apiFetch('/api/faculty/pilot-feedback');
    if (res.status === 401 || res.status === 403) {
      return {
        notes: [],
        status: 'unauthenticated',
        error: 'Sign in with a faculty/admin RVCE account to view pilot feedback logs.',
      };
    }
    if (res.status === 404 || res.status === 501) {
      return {
        notes: [],
        status: 'unavailable',
        error:
          'Pilot feedback log endpoint (GET /api/faculty/pilot-feedback) is not yet deployed on apps/api.',
      };
    }
    const ct = res.headers.get('content-type') ?? '';
    if (res.ok && ct.includes('application/json')) {
      const data = (await res.json()) as PilotFeedbackNote[] | { notes?: PilotFeedbackNote[] };
      return {
        notes: Array.isArray(data) ? data : (data.notes ?? []),
        status: 'api',
        error: null,
      };
    }
    return {
      notes: [],
      status: 'error',
      error: await readApiError(res, `Failed to load pilot feedback (${res.status}).`),
    };
  } catch (err) {
    return {
      notes: [],
      status: 'error',
      error: err instanceof Error ? err.message : 'Unable to reach /api/faculty/pilot-feedback.',
    };
  }
}

export async function addPilotFeedbackNote(
  note: Omit<PilotFeedbackNote, 'id' | 'createdAt'>,
  currentNotes: PilotFeedbackNote[] = [],
): Promise<PilotFeedbackSaveResult> {
  try {
    const res = await apiFetch('/api/faculty/pilot-feedback', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(note),
    });
    if (res.status === 404 || res.status === 501) {
      return {
        ok: false,
        notes: currentNotes,
        error:
          'Pilot feedback endpoint (POST /api/faculty/pilot-feedback) is not yet deployed on apps/api.',
      };
    }
    if (!res.ok) {
      return {
        ok: false,
        notes: currentNotes,
        error: await readApiError(res, `Failed to save pilot feedback (${res.status}).`),
      };
    }
    const reloaded = await fetchPilotFeedbackNotes();
    return { ok: true, notes: reloaded.notes };
  } catch (err) {
    return {
      ok: false,
      notes: currentNotes,
      error: err instanceof Error ? err.message : 'Unable to reach /api/faculty/pilot-feedback.',
    };
  }
}
