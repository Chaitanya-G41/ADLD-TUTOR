import type { AnnouncementItem } from '../types/domain';
import { apiFetch, readApiError } from '../api/http';
import { refreshNotifications } from './notifications';

export interface AnnouncementsFetchResult {
  items: AnnouncementItem[];
  fromBackend: boolean;
  status: 'api' | 'unavailable' | 'unauthenticated' | 'error';
  error: string | null;
}

export interface AnnouncementMutationResult {
  ok: boolean;
  items: AnnouncementItem[];
  error?: string;
}

export async function fetchAnnouncements(): Promise<AnnouncementsFetchResult> {
  try {
    const res = await apiFetch('/api/announcements');
    if (res.status === 401 || res.status === 403) {
      return {
        items: [],
        fromBackend: false,
        status: 'unauthenticated',
        error: 'Sign in with your RVCE account to load announcements.',
      };
    }
    if (res.status === 404 || res.status === 501) {
      return {
        items: [],
        fromBackend: false,
        status: 'unavailable',
        error:
          'Announcements backend endpoint (GET /api/announcements) is not yet deployed on apps/api.',
      };
    }
    const ct = res.headers.get('content-type') ?? '';
    if (res.ok && ct.includes('application/json')) {
      const data = (await res.json()) as AnnouncementItem[] | { items?: AnnouncementItem[] };
      const items = Array.isArray(data) ? data : (data.items ?? []);
      return { items, fromBackend: true, status: 'api', error: null };
    }
    return {
      items: [],
      fromBackend: false,
      status: 'error',
      error: await readApiError(res, `Failed to load announcements (${res.status}).`),
    };
  } catch (err) {
    return {
      items: [],
      fromBackend: false,
      status: 'error',
      error: err instanceof Error ? err.message : 'Unable to reach /api/announcements.',
    };
  }
}

export async function saveAnnouncement(
  item: AnnouncementItem,
  currentItems: AnnouncementItem[] = [],
): Promise<AnnouncementMutationResult> {
  try {
    const res = await apiFetch('/api/announcements', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(item),
    });
    if (res.status === 404 || res.status === 501) {
      return {
        ok: false,
        items: currentItems,
        error:
          'Announcement publish endpoint (POST /api/announcements) is not yet deployed on apps/api.',
      };
    }
    if (!res.ok) {
      return {
        ok: false,
        items: currentItems,
        error: await readApiError(res, `Failed to save announcement (${res.status}).`),
      };
    }
    const reloaded = await fetchAnnouncements();
    if (item.status === 'published' || item.status === 'scheduled') {
      refreshNotifications();
    }
    return { ok: true, items: reloaded.items };
  } catch (err) {
    return {
      ok: false,
      items: currentItems,
      error: err instanceof Error ? err.message : 'Unable to reach /api/announcements.',
    };
  }
}

export async function markAnnouncementRead(
  id: string,
): Promise<{ ok: boolean; error?: string }> {
  try {
    const res = await apiFetch(`/api/announcements/${encodeURIComponent(id)}/read`, {
      method: 'POST',
    });
    if (res.status === 404 || res.status === 501) {
      return {
        ok: false,
        error:
          'Announcement read acknowledgement endpoint (POST /api/announcements/{id}/read) is not yet deployed on apps/api.',
      };
    }
    if (!res.ok) {
      return {
        ok: false,
        error: await readApiError(res, `Failed to mark announcement read (${res.status}).`),
      };
    }
    refreshNotifications();
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to reach /api/announcements.',
    };
  }
}
