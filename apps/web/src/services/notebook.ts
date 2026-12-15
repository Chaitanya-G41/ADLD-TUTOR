import type { LabNotebookEntry } from '../types/domain';
import { apiFetch, readApiError } from '../api/http';
import { refreshNotifications } from './notifications';

export interface NotebookLoadResult {
  entries: LabNotebookEntry[];
  fromBackend: boolean;
  status: 'api' | 'unavailable' | 'unauthenticated' | 'error';
  error: string | null;
}

export interface NotebookMutationResult {
  entries: LabNotebookEntry[];
  ok: boolean;
  error?: string;
}

function sortChronological(list: LabNotebookEntry[]): LabNotebookEntry[] {
  return [...list].sort(
    (a, b) =>
      b.date.localeCompare(a.date) ||
      b.updatedAt.localeCompare(a.updatedAt),
  );
}

export async function fetchNotebookEntries(): Promise<NotebookLoadResult> {
  try {
    const res = await apiFetch('/api/lab-notebook');
    if (res.status === 401 || res.status === 403) {
      return {
        entries: [],
        fromBackend: false,
        status: 'unauthenticated',
        error: 'Sign in with your RVCE account to load your Lab Notebook.',
      };
    }
    if (res.status === 404 || res.status === 501) {
      return {
        entries: [],
        fromBackend: false,
        status: 'unavailable',
        error:
          'Lab Notebook persistence endpoint (/api/lab-notebook) is not yet deployed on apps/api.',
      };
    }
    const ct = res.headers.get('content-type') ?? '';
    if (res.ok && ct.includes('application/json')) {
      const payload = (await res.json()) as LabNotebookEntry[] | { entries?: LabNotebookEntry[] };
      const entries = Array.isArray(payload) ? payload : (payload.entries ?? []);
      return {
        entries: sortChronological(entries),
        fromBackend: true,
        status: 'api',
        error: null,
      };
    }
    return {
      entries: [],
      fromBackend: false,
      status: 'error',
      error: await readApiError(res, `Failed to load Lab Notebook (${res.status}).`),
    };
  } catch (err) {
    return {
      entries: [],
      fromBackend: false,
      status: 'error',
      error: err instanceof Error ? err.message : 'Unable to reach /api/lab-notebook.',
    };
  }
}

export async function saveNotebookEntry(
  entry: LabNotebookEntry,
  currentEntries: LabNotebookEntry[] = [],
): Promise<NotebookMutationResult> {
  try {
    const res = await apiFetch('/api/lab-notebook', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(entry),
    });
    if (res.status === 404 || res.status === 501) {
      return {
        entries: currentEntries,
        ok: false,
        error: 'Lab Notebook backend (/api/lab-notebook) is not yet deployed on apps/api.',
      };
    }
    if (!res.ok) {
      return {
        entries: currentEntries,
        ok: false,
        error: await readApiError(res, `Failed to save notebook entry (${res.status}).`),
      };
    }
    const reloaded = await fetchNotebookEntries();
    refreshNotifications();
    return { entries: reloaded.entries, ok: true };
  } catch (err) {
    return {
      entries: currentEntries,
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to reach /api/lab-notebook.',
    };
  }
}

export async function deleteNotebookEntry(
  id: string,
  currentEntries: LabNotebookEntry[] = [],
): Promise<NotebookMutationResult> {
  try {
    const res = await apiFetch(`/api/lab-notebook/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
    if (res.status === 404 || res.status === 501) {
      return {
        entries: currentEntries,
        ok: false,
        error: 'Lab Notebook delete endpoint (DELETE /api/lab-notebook/{id}) is not yet deployed on apps/api.',
      };
    }
    if (!res.ok) {
      return {
        entries: currentEntries,
        ok: false,
        error: await readApiError(res, `Failed to delete notebook entry (${res.status}).`),
      };
    }
    const reloaded = await fetchNotebookEntries();
    return { entries: reloaded.entries, ok: true };
  } catch (err) {
    return {
      entries: currentEntries,
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to reach /api/lab-notebook.',
    };
  }
}
