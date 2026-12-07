import type { LabNotebookEntry } from '../types/domain';
import { addLocalNotification } from './notifications';

const NOTEBOOK_KEY = 'adld_student_lab_notebook_v1';

function readEntries(): LabNotebookEntry[] {
  const raw = localStorage.getItem(NOTEBOOK_KEY);
  if (!raw) return [];
  try {
    return JSON.parse(raw) as LabNotebookEntry[];
  } catch {
    return [];
  }
}

function sortChronological(entries: LabNotebookEntry[]): LabNotebookEntry[] {
  return [...entries].sort((a, b) => a.date.localeCompare(b.date));
}

export async function fetchNotebookEntries(): Promise<{
  entries: LabNotebookEntry[];
  fromBackend: boolean;
}> {
  try {
    const response = await fetch('/api/lab-notebook', { credentials: 'include' });
    const ct = response.headers.get('content-type') ?? '';
    if (response.ok && ct.includes('application/json')) {
      const entries = (await response.json()) as LabNotebookEntry[];
      return { entries: sortChronological(entries), fromBackend: true };
    }
  } catch {
    // Backend endpoint pending on Chaitanya's track.
  }

  return { entries: sortChronological(readEntries()), fromBackend: false };
}

export async function saveNotebookEntry(
  entry: LabNotebookEntry,
): Promise<LabNotebookEntry[]> {
  try {
    await fetch('/api/lab-notebook', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(entry),
    });
  } catch {
    // Persist locally while backend is pending.
  }

  const current = readEntries();
  const exists = current.some((item) => item.id === entry.id);
  const next = sortChronological(
    exists
      ? current.map((item) => (item.id === entry.id ? entry : item))
      : [...current, entry],
  );
  localStorage.setItem(NOTEBOOK_KEY, JSON.stringify(next));

  addLocalNotification({
    kind: 'lab-update',
    title: 'Lab notebook updated',
    message: `${entry.experimentNumber}: ${entry.experimentTitle} (${entry.status})`,
    targetRoute: '/lab-notebook',
  });

  return next;
}

export function deleteNotebookEntry(id: string): LabNotebookEntry[] {
  const next = sortChronological(readEntries().filter((item) => item.id !== id));
  localStorage.setItem(NOTEBOOK_KEY, JSON.stringify(next));
  return next;
}
