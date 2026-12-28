import type { AppNotification } from '../types/domain';
import { apiFetch } from '../api/http';

const listeners = new Set<() => void>();

export function subscribeNotifications(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function refreshNotifications(): void {
  listeners.forEach((fn) => fn());
}

interface RawBackendNotification {
  id: string;
  kind: string;
  target_id: string;
  read: boolean;
  created_at: string;
  title?: string;
  message?: string;
  target_route?: string;
}

function mapKind(kind: string): AppNotification['kind'] {
  if (kind === 'announcement') return 'announcement';
  if (kind === 'thread_reply' || kind === 'doubt_reply' || kind === 'doubt-reply') return 'doubt-reply';
  if (kind === 'faculty_verified' || kind === 'faculty-verified') return 'faculty-verified';
  if (kind === 'question_published' || kind === 'question-published') return 'question-published';
  if (kind === 'lab_update' || kind === 'lab-update') return 'lab-update';
  if (kind === 'assignment') return 'assignment';
  if (kind === 'ai_tutor' || kind === 'ai-tutor') return 'ai-tutor';
  return 'doubt-reply';
}

function mapTargetRoute(kind: string, targetId: string): string {
  if (kind === 'announcement') {
    return '/announcements';
  }
  if (kind === 'thread_reply' || kind === 'doubt_reply' || kind === 'doubt-reply' || kind === 'faculty_verified') {
    return targetId ? `/doubts?thread=${encodeURIComponent(targetId)}` : '/doubts';
  }
  if (kind === 'question_published' || kind === 'question-published') {
    return '/practice';
  }
  if (kind === 'lab_update' || kind === 'lab-update') {
    return targetId ? `/lab/prelab/${encodeURIComponent(targetId)}` : '/lab';
  }
  if (kind === 'assignment') {
    return '/assignments';
  }
  return '/';
}

function mapNotification(raw: RawBackendNotification): AppNotification {
  return {
    id: raw.id,
    kind: mapKind(raw.kind),
    title: raw.title ?? `${raw.kind.replace(/_/g, ' ')}`,
    message: raw.message ?? (raw.kind === 'thread_reply' ? 'Someone replied to a thread you follow.' : raw.kind.replace(/_/g, ' ')),
    createdAt: raw.created_at,
    read: Boolean(raw.read),
    targetRoute: raw.target_route ?? mapTargetRoute(raw.kind, raw.target_id),
  };
}

export async function fetchNotifications(): Promise<{
  items: AppNotification[];
  fromBackend: boolean;
}> {
  try {
    const res = await apiFetch('/api/notifications');
    const ct = res.headers.get('content-type') ?? '';
    if (res.ok && ct.includes('application/json')) {
      const data = (await res.json()) as
        | { notifications?: RawBackendNotification[] }
        | AppNotification[];
      if (Array.isArray(data)) {
        return { items: data, fromBackend: true };
      }
      const mapped = (data.notifications ?? []).map(mapNotification);
      return { items: mapped, fromBackend: true };
    }
  } catch {
    // Fall through to unavailable state without faking notifications.
  }
  return { items: [], fromBackend: false };
}

export async function markNotificationRead(id: string): Promise<AppNotification[]> {
  try {
    const res = await apiFetch(`/api/notifications/${encodeURIComponent(id)}/read`, {
      method: 'POST',
    });
    if (res.ok) {
      const updated = await fetchNotifications();
      return updated.items;
    }
  } catch {
    // Backend read acknowledgement endpoint not deployed yet.
  }
  const current = await fetchNotifications();
  return current.items.map((item) => (item.id === id ? { ...item, read: true } : item));
}

export async function markAllNotificationsRead(): Promise<AppNotification[]> {
  try {
    const res = await apiFetch('/api/notifications/read-all', { method: 'POST' });
    if (res.ok) {
      const updated = await fetchNotifications();
      return updated.items;
    }
  } catch {
    // Backend read-all acknowledgement endpoint not deployed yet.
  }
  const current = await fetchNotifications();
  return current.items.map((item) => ({ ...item, read: true }));
}
