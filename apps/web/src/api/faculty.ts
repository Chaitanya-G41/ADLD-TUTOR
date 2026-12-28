import type { VideoQueueItem } from '../types/domain';
import { apiFetch, readApiError } from './http';

export interface VideoQueueFetchResult {
  items: VideoQueueItem[];
  status: 'api' | 'unauthenticated' | 'unavailable' | 'error';
  error: string | null;
}

export interface VideoMutationResult {
  ok: boolean;
  item?: VideoQueueItem;
  error?: string;
}

/**
 * Fetches queued YouTube RSS video drafts awaiting faculty review from the backend.
 * Returns explicit 'unavailable' status when /api/faculty/videos is not yet deployed.
 */
export async function fetchVideoQueue(): Promise<VideoQueueFetchResult> {
  try {
    const res = await apiFetch('/api/faculty/videos');
    if (res.status === 401 || res.status === 403) {
      return {
        items: [],
        status: 'unauthenticated',
        error: 'Sign in with a faculty RVCE account to manage the YouTube RSS review queue.',
      };
    }
    if (res.status === 404 || res.status === 501) {
      return {
        items: [],
        status: 'unavailable',
        error:
          'YouTube RSS backend queue (/api/faculty/videos) is not yet deployed on apps/api. Verified channel IDs and background RSS polling are still required.',
      };
    }
    const ct = res.headers.get('content-type') ?? '';
    if (res.ok && ct.includes('application/json')) {
      const payload = (await res.json()) as VideoQueueItem[] | { items?: VideoQueueItem[] };
      const items = Array.isArray(payload) ? payload : (payload.items ?? []);
      return { items, status: 'api', error: null };
    }
    return {
      items: [],
      status: 'error',
      error: await readApiError(res, `Failed to load video queue (HTTP ${res.status}).`),
    };
  } catch (err) {
    return {
      items: [],
      status: 'error',
      error: err instanceof Error ? err.message : 'Unable to reach /api/faculty/videos.',
    };
  }
}

export async function triggerYouTubeRssSync(): Promise<{
  ok: boolean;
  imported?: number;
  error?: string;
}> {
  try {
    const res = await apiFetch('/api/faculty/videos/sync', { method: 'POST' });
    if (res.status === 404 || res.status === 501) {
      return {
        ok: false,
        error:
          'YouTube RSS sync endpoint (POST /api/faculty/videos/sync) is not yet available on the backend.',
      };
    }
    if (!res.ok) {
      return { ok: false, error: await readApiError(res, `RSS sync failed (${res.status}).`) };
    }
    const payload = (await res.json()) as { imported?: number };
    return { ok: true, imported: payload.imported ?? 0 };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Network error calling /api/faculty/videos/sync.',
    };
  }
}

export async function createFacultyVideoItem(payload: {
  urlOrId: string;
  title: string;
  assignedTopicIds?: string[];
  publish?: boolean;
}): Promise<VideoMutationResult> {
  try {
    const res = await apiFetch('/api/faculty/videos', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      return {
        ok: false,
        error: await readApiError(res, 'Failed to add YouTube video to queue.'),
      };
    }
    const item = (await res.json()) as VideoQueueItem;
    return { ok: true, item };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to reach backend video endpoint.',
    };
  }
}

export async function updateFacultyVideoItem(
  videoId: string,
  patch: Partial<Pick<VideoQueueItem, 'assignedTopicId' | 'assignedTopicIds' | 'chapters' | 'status'>>,
): Promise<VideoMutationResult> {
  try {
    const res = await apiFetch(`/api/faculty/videos/${encodeURIComponent(videoId)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    if (res.status === 404 || res.status === 501) {
      return {
        ok: false,
        error:
          'Video update endpoint (PATCH /api/faculty/videos/{id}) is not yet available on the backend.',
      };
    }
    if (!res.ok) {
      return {
        ok: false,
        error: await readApiError(res, `Failed to update video ${videoId}.`),
      };
    }
    const item = (await res.json()) as VideoQueueItem;
    return { ok: true, item };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to reach backend video endpoint.',
    };
  }
}

export async function fetchPublishedVideosForTopic(
  topicId: string,
): Promise<{ videos: VideoQueueItem[]; available: boolean }> {
  try {
    const res = await apiFetch(`/api/videos?topic=${encodeURIComponent(topicId)}`);
    const ct = res.headers.get('content-type') ?? '';
    if (res.ok && ct.includes('application/json')) {
      const payload = (await res.json()) as VideoQueueItem[] | { items?: VideoQueueItem[] };
      const videos = (Array.isArray(payload) ? payload : (payload.items ?? [])).filter(
        (v) => v.status === 'published',
      );
      return { videos, available: true };
    }
    return { videos: [], available: res.status !== 404 && res.status !== 501 };
  } catch {
    return { videos: [], available: false };
  }
}
