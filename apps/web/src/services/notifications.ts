import type { AppNotification, NotificationKind } from '../types/domain';

const NOTIFICATIONS_KEY = 'adld_notifications_v1';
const CHANGE_EVENT = 'adld-notifications-changed';

function readStored(): AppNotification[] {
  const raw = localStorage.getItem(NOTIFICATIONS_KEY);
  if (!raw) return [];
  try {
    return JSON.parse(raw) as AppNotification[];
  } catch {
    return [];
  }
}

function writeStored(items: AppNotification[]): void {
  localStorage.setItem(NOTIFICATIONS_KEY, JSON.stringify(items));
  window.dispatchEvent(new CustomEvent(CHANGE_EVENT));
}

export async function fetchNotifications(): Promise<{
  items: AppNotification[];
  fromBackend: boolean;
}> {
  try {
    const response = await fetch('/api/notifications', { credentials: 'include' });
    const contentType = response.headers.get('content-type') ?? '';
    if (response.ok && contentType.includes('application/json')) {
      const items = (await response.json()) as AppNotification[];
      return { items, fromBackend: true };
    }
  } catch {
    // Backend notifications endpoint lives on Chaitanya's Phase 3 track.
  }

  return { items: readStored(), fromBackend: false };
}

export function addLocalNotification(params: {
  kind: NotificationKind;
  title: string;
  message: string;
  targetRoute: string;
}): AppNotification {
  const entry: AppNotification = {
    id: `notif-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    kind: params.kind,
    title: params.title,
    message: params.message,
    targetRoute: params.targetRoute,
    createdAt: new Date().toISOString(),
    read: false,
  };
  const next = [entry, ...readStored()].slice(0, 40);
  writeStored(next);
  return entry;
}

export async function markNotificationRead(id: string): Promise<AppNotification[]> {
  try {
    await fetch(`/api/notifications/${encodeURIComponent(id)}/read`, {
      method: 'POST',
      credentials: 'include',
    });
  } catch {
    // Update local store when backend is unavailable.
  }
  const next = readStored().map((item) =>
    item.id === id ? { ...item, read: true } : item,
  );
  writeStored(next);
  return next;
}

export async function markAllNotificationsRead(): Promise<AppNotification[]> {
  try {
    await fetch('/api/notifications/read-all', {
      method: 'POST',
      credentials: 'include',
    });
  } catch {
    // Update local store when backend is unavailable.
  }
  const next = readStored().map((item) => ({ ...item, read: true }));
  writeStored(next);
  return next;
}

export function subscribeNotifications(listener: () => void): () => void {
  window.addEventListener(CHANGE_EVENT, listener);
  return () => window.removeEventListener(CHANGE_EVENT, listener);
}
