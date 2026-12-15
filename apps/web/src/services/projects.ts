import type { ELProjectBatch, ELReviewPhase } from '../types/domain';
import { apiFetch, readApiError } from '../api/http';
import { refreshNotifications } from './notifications';

export interface ProjectBatchesFetchResult {
  batches: ELProjectBatch[];
  fromBackend: boolean;
  status: 'api' | 'unavailable' | 'unauthenticated' | 'error';
  error: string | null;
}

export interface ProjectBatchMutationResult {
  ok: boolean;
  batches: ELProjectBatch[];
  error?: string;
}

export function createDefaultPhases(deadline: string): [
  ELReviewPhase,
  ELReviewPhase,
  ELReviewPhase,
] {
  const now = new Date().toISOString();
  return [
    {
      phaseNumber: 1,
      title: 'Phase 1: Proposal & Design',
      objectives: 'Block diagram, IC list, truth/state tables, and unit mapping',
      deadline,
      submissionSummary: '',
      attachmentUrlOrName: '',
      facultyFeedback: '',
      status: 'Not Started',
      marks: null,
      maxMarks: 10,
      updatedAt: now,
    },
    {
      phaseNumber: 2,
      title: 'Phase 2: Implementation & Simulation',
      objectives: 'Verified virtual simulation / hardware prototype demonstration',
      deadline,
      submissionSummary: '',
      attachmentUrlOrName: '',
      facultyFeedback: '',
      status: 'Not Started',
      marks: null,
      maxMarks: 15,
      updatedAt: now,
    },
    {
      phaseNumber: 3,
      title: 'Phase 3: Final Report & Viva',
      objectives: 'Final report, waveform evidence, and viva assessment',
      deadline,
      submissionSummary: '',
      attachmentUrlOrName: '',
      facultyFeedback: '',
      status: 'Not Started',
      marks: null,
      maxMarks: 25,
      updatedAt: now,
    },
  ];
}

export async function fetchProjectBatches(): Promise<ProjectBatchesFetchResult> {
  try {
    const res = await apiFetch('/api/faculty/projects');
    if (res.status === 401 || res.status === 403) {
      return {
        batches: [],
        fromBackend: false,
        status: 'unauthenticated',
        error: 'Sign in with a faculty RVCE account to manage EL project batches.',
      };
    }
    if (res.status === 404 || res.status === 501) {
      return {
        batches: [],
        fromBackend: false,
        status: 'unavailable',
        error:
          'EL project batches endpoint (GET /api/faculty/projects) is not yet deployed on apps/api.',
      };
    }
    const ct = res.headers.get('content-type') ?? '';
    if (res.ok && ct.includes('application/json')) {
      const data = (await res.json()) as ELProjectBatch[] | { batches?: ELProjectBatch[] };
      return {
        batches: Array.isArray(data) ? data : (data.batches ?? []),
        fromBackend: true,
        status: 'api',
        error: null,
      };
    }
    return {
      batches: [],
      fromBackend: false,
      status: 'error',
      error: await readApiError(res, `Failed to load EL project batches (${res.status}).`),
    };
  } catch (err) {
    return {
      batches: [],
      fromBackend: false,
      status: 'error',
      error: err instanceof Error ? err.message : 'Unable to reach /api/faculty/projects.',
    };
  }
}

export async function saveProjectBatch(
  batch: ELProjectBatch,
  currentBatches: ELProjectBatch[] = [],
): Promise<ProjectBatchMutationResult> {
  try {
    const res = await apiFetch('/api/faculty/projects', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(batch),
    });
    if (res.status === 404 || res.status === 501) {
      return {
        ok: false,
        batches: currentBatches,
        error:
          'EL project batch save endpoint (POST /api/faculty/projects) is not yet deployed on apps/api.',
      };
    }
    if (!res.ok) {
      return {
        ok: false,
        batches: currentBatches,
        error: await readApiError(res, `Failed to save project batch (${res.status}).`),
      };
    }
    const reloaded = await fetchProjectBatches();
    refreshNotifications();
    return { ok: true, batches: reloaded.batches };
  } catch (err) {
    return {
      ok: false,
      batches: currentBatches,
      error: err instanceof Error ? err.message : 'Unable to reach /api/faculty/projects.',
    };
  }
}

export async function deleteProjectBatch(
  id: string,
  currentBatches: ELProjectBatch[] = [],
): Promise<ProjectBatchMutationResult> {
  try {
    const res = await apiFetch(`/api/faculty/projects/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
    if (res.status === 404 || res.status === 501) {
      return {
        ok: false,
        batches: currentBatches,
        error:
          'EL project batch delete endpoint (DELETE /api/faculty/projects/{id}) is not yet deployed on apps/api.',
      };
    }
    if (!res.ok) {
      return {
        ok: false,
        batches: currentBatches,
        error: await readApiError(res, `Failed to delete project batch (${res.status}).`),
      };
    }
    const reloaded = await fetchProjectBatches();
    return { ok: true, batches: reloaded.batches };
  } catch (err) {
    return {
      ok: false,
      batches: currentBatches,
      error: err instanceof Error ? err.message : 'Unable to reach /api/faculty/projects.',
    };
  }
}
