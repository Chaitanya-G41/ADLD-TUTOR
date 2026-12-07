import type { AnnouncementItem } from '../types/domain';
import { addLocalNotification } from './notifications';

const ANNOUNCEMENTS_KEY = 'adld_announcements_v1';
const READ_IDS_KEY = 'adld_announcements_read_ids_v1';

function readStored(): AnnouncementItem[] {
  const raw = localStorage.getItem(ANNOUNCEMENTS_KEY);
  if (!raw) return [];
  try {
    return JSON.parse(raw) as AnnouncementItem[];
  } catch {
    return [];
  }
}

function getReadIds(): string[] {
  const raw = localStorage.getItem(READ_IDS_KEY);
  if (!raw) return [];
  try {
    return JSON.parse(raw) as string[];
  } catch {
    return [];
  }
}

export async function fetchAnnouncements(): Promise<{
  items: AnnouncementItem[];
  fromBackend: boolean;
}> {
  const readIds = new Set(getReadIds());
  try {
    const response = await fetch('/api/announcements', { credentials: 'include' });
    const ct = response.headers.get('content-type') ?? '';
    if (response.ok && ct.includes('application/json')) {
      const items = (await response.json()) as AnnouncementItem[];
      return {
        items: items.map((item) => ({
          ...item,
          readByMe: item.readByMe ?? readIds.has(item.id),
        })),
        fromBackend: true,
      };
    }
  } catch {
    // Backend announcements API pending on Chaitanya's track.
  }

  return {
    items: readStored().map((item) => ({ ...item, readByMe: readIds.has(item.id) })),
    fromBackend: false,
  };
}

export async function saveAnnouncement(
  item: AnnouncementItem,
): Promise<AnnouncementItem[]> {
  try {
    await fetch('/api/faculty/announcements', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(item),
    });
  } catch {
    // Local fallback below.
  }

  const current = readStored();
  const exists = current.some((a) => a.id === item.id);
  const next = exists
    ? current.map((a) => (a.id === item.id ? item : a))
    : [item, ...current];
  localStorage.setItem(ANNOUNCEMENTS_KEY, JSON.stringify(next));

  if (item.status === 'published') {
    addLocalNotification({
      kind: 'assignment',
      title: `Announcement (${item.priority.toUpperCase()}): ${item.title}`,
      message: `Audience: ${item.targetAudience}`,
      targetRoute: '/announcements',
    });
  }

  const readIds = new Set(getReadIds());
  return next.map((a) => ({ ...a, readByMe: readIds.has(a.id) }));
}

export function markAnnouncementRead(id: string): string[] {
  const next = Array.from(new Set([...getReadIds(), id]));
  localStorage.setItem(READ_IDS_KEY, JSON.stringify(next));
  return next;
}
