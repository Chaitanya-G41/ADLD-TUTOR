import type { AssignmentItem, AssignmentSubmission } from '../types/domain';
import { apiFetch, readApiError } from '../api/http';
import { refreshNotifications } from './notifications';

export type ServiceLoadStatus = 'api' | 'unavailable' | 'unauthenticated' | 'error';

export interface AssignmentsFetchResult {
  items: AssignmentItem[];
  fromBackend: boolean;
  status: ServiceLoadStatus;
  error: string | null;
}

export interface AssignmentMutationResult {
  ok: boolean;
  items: AssignmentItem[];
  error?: string;
}

export interface SubmissionsMutationResult {
  ok: boolean;
  submissions: AssignmentSubmission[];
  error?: string;
}

export function isAssignmentOverdue(assignment: AssignmentItem): boolean {
  const deadlineMs = new Date(assignment.deadline).getTime();
  if (Number.isNaN(deadlineMs)) return false;
  return Date.now() > deadlineMs && assignment.status !== 'closed';
}

export async function fetchAssignments(): Promise<AssignmentsFetchResult> {
  try {
    const res = await apiFetch('/api/assignments');
    if (res.status === 401 || res.status === 403) {
      return {
        items: [],
        fromBackend: false,
        status: 'unauthenticated',
        error: 'Sign in with your RVCE Google account to load assignments.',
      };
    }
    if (res.status === 404 || res.status === 501) {
      return {
        items: [],
        fromBackend: false,
        status: 'unavailable',
        error:
          'Assignments backend endpoint (GET /api/assignments) is not yet deployed on apps/api.',
      };
    }
    const ct = res.headers.get('content-type') ?? '';
    if (res.ok && ct.includes('application/json')) {
      const data = (await res.json()) as AssignmentItem[] | { items?: AssignmentItem[] };
      return {
        items: Array.isArray(data) ? data : (data.items ?? []),
        fromBackend: true,
        status: 'api',
        error: null,
      };
    }
    return {
      items: [],
      fromBackend: false,
      status: 'error',
      error: await readApiError(res, `Failed to load assignments (${res.status}).`),
    };
  } catch (err) {
    return {
      items: [],
      fromBackend: false,
      status: 'error',
      error: err instanceof Error ? err.message : 'Unable to reach /api/assignments.',
    };
  }
}

export async function saveAssignment(
  item: AssignmentItem,
  currentItems: AssignmentItem[] = [],
): Promise<AssignmentMutationResult> {
  try {
    const res = await apiFetch('/api/assignments', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(item),
    });
    if (res.status === 404 || res.status === 501) {
      return {
        ok: false,
        items: currentItems,
        error:
          'Assignment save endpoint (POST /api/assignments) is not yet deployed on apps/api.',
      };
    }
    if (!res.ok) {
      return {
        ok: false,
        items: currentItems,
        error: await readApiError(res, `Failed to save assignment (${res.status}).`),
      };
    }
    const reloaded = await fetchAssignments();
    if (item.status === 'published') {
      refreshNotifications();
    }
    return { ok: true, items: reloaded.items };
  } catch (err) {
    return {
      ok: false,
      items: currentItems,
      error: err instanceof Error ? err.message : 'Unable to reach /api/assignments.',
    };
  }
}

export async function deleteAssignment(
  id: string,
  currentItems: AssignmentItem[] = [],
): Promise<AssignmentMutationResult> {
  try {
    const res = await apiFetch(`/api/assignments/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
    if (res.status === 404 || res.status === 501) {
      return {
        ok: false,
        items: currentItems,
        error:
          'Assignment delete endpoint (DELETE /api/assignments/{id}) is not yet deployed on apps/api.',
      };
    }
    if (!res.ok) {
      return {
        ok: false,
        items: currentItems,
        error: await readApiError(res, `Failed to delete assignment (${res.status}).`),
      };
    }
    const reloaded = await fetchAssignments();
    return { ok: true, items: reloaded.items };
  } catch (err) {
    return {
      ok: false,
      items: currentItems,
      error: err instanceof Error ? err.message : 'Unable to reach /api/assignments.',
    };
  }
}

export async function fetchAssignmentSubmissions(
  assignmentId?: string,
): Promise<{
  submissions: AssignmentSubmission[];
  fromBackend: boolean;
  error: string | null;
}> {
  const qs = assignmentId ? `?assignmentId=${encodeURIComponent(assignmentId)}` : '';
  try {
    const res = await apiFetch(`/api/assignments/submissions${qs}`);
    if (res.status === 404 || res.status === 501) {
      return {
        submissions: [],
        fromBackend: false,
        error:
          'Submissions endpoint (GET /api/assignments/submissions) is not yet deployed on apps/api.',
      };
    }
    const ct = res.headers.get('content-type') ?? '';
    if (res.ok && ct.includes('application/json')) {
      const data = (await res.json()) as
        | AssignmentSubmission[]
        | { submissions?: AssignmentSubmission[] };
      return {
        submissions: Array.isArray(data) ? data : (data.submissions ?? []),
        fromBackend: true,
        error: null,
      };
    }
    return {
      submissions: [],
      fromBackend: false,
      error: await readApiError(res, `Failed to load submissions (${res.status}).`),
    };
  } catch (err) {
    return {
      submissions: [],
      fromBackend: false,
      error: err instanceof Error ? err.message : 'Unable to reach /api/assignments/submissions.',
    };
  }
}

export async function saveAssignmentSubmission(
  sub: AssignmentSubmission,
  currentSubmissions: AssignmentSubmission[] = [],
): Promise<SubmissionsMutationResult> {
  try {
    const res = await apiFetch(
      `/api/assignments/${encodeURIComponent(sub.assignmentId)}/submit`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(sub),
      },
    );
    if (res.status === 404 || res.status === 501) {
      return {
        ok: false,
        submissions: currentSubmissions,
        error:
          'Assignment submission endpoint (POST /api/assignments/{id}/submit) is not yet deployed on apps/api.',
      };
    }
    if (!res.ok) {
      return {
        ok: false,
        submissions: currentSubmissions,
        error: await readApiError(res, `Failed to submit assignment (${res.status}).`),
      };
    }
    const reloaded = await fetchAssignmentSubmissions();
    refreshNotifications();
    return { ok: true, submissions: reloaded.submissions };
  } catch (err) {
    return {
      ok: false,
      submissions: currentSubmissions,
      error:
        err instanceof Error
          ? err.message
          : 'Unable to reach /api/assignments/{id}/submit.',
    };
  }
}
