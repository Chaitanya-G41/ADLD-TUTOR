import type { AssignmentItem, AssignmentSubmission } from '../types/domain';
import { addLocalNotification } from './notifications';

const ASSIGNMENTS_KEY = 'adld_assignments_v1';
const SUBMISSIONS_KEY = 'adld_assignment_submissions_v1';

function readJson<T>(key: string, fallback: T): T {
  const raw = localStorage.getItem(key);
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function isAssignmentOverdue(assignment: AssignmentItem): boolean {
  if (assignment.status !== 'published' || !assignment.deadline) return false;
  return new Date(assignment.deadline).getTime() < Date.now();
}

export async function fetchAssignments(): Promise<{
  items: AssignmentItem[];
  fromBackend: boolean;
}> {
  try {
    const response = await fetch('/api/assignments', { credentials: 'include' });
    const ct = response.headers.get('content-type') ?? '';
    if (response.ok && ct.includes('application/json')) {
      const items = (await response.json()) as AssignmentItem[];
      return { items, fromBackend: true };
    }
  } catch {
    // Backend assignment API pending on Chaitanya's track.
  }
  return { items: readJson<AssignmentItem[]>(ASSIGNMENTS_KEY, []), fromBackend: false };
}

export async function saveAssignment(item: AssignmentItem): Promise<AssignmentItem[]> {
  try {
    await fetch('/api/faculty/assignments', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(item),
    });
  } catch {
    // Local fallback below.
  }

  const current = readJson<AssignmentItem[]>(ASSIGNMENTS_KEY, []);
  const exists = current.some((a) => a.id === item.id);
  const next = exists
    ? current.map((a) => (a.id === item.id ? item : a))
    : [item, ...current];
  localStorage.setItem(ASSIGNMENTS_KEY, JSON.stringify(next));

  if (item.status === 'published') {
    addLocalNotification({
      kind: 'assignment',
      title: `Assignment published: ${item.title}`,
      message: `${item.topicId} (${item.co}) · Due ${item.deadline || 'TBD'}`,
      targetRoute: '/assignments',
    });
  }

  return next;
}

export function deleteAssignment(id: string): AssignmentItem[] {
  const next = readJson<AssignmentItem[]>(ASSIGNMENTS_KEY, []).filter(
    (a) => a.id !== id,
  );
  localStorage.setItem(ASSIGNMENTS_KEY, JSON.stringify(next));
  return next;
}

export async function fetchAssignmentSubmissions(
  assignmentId?: string,
): Promise<AssignmentSubmission[]> {
  const all = readJson<AssignmentSubmission[]>(SUBMISSIONS_KEY, []);
  return assignmentId
    ? all.filter((s) => s.assignmentId === assignmentId)
    : all;
}

export async function saveAssignmentSubmission(
  submission: AssignmentSubmission,
): Promise<AssignmentSubmission[]> {
  try {
    await fetch(`/api/assignments/${encodeURIComponent(submission.assignmentId)}/submit`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(submission),
    });
  } catch {
    // Local fallback below.
  }

  const all = readJson<AssignmentSubmission[]>(SUBMISSIONS_KEY, []);
  const exists = all.some((s) => s.id === submission.id);
  const next = exists
    ? all.map((s) => (s.id === submission.id ? submission : s))
    : [submission, ...all];
  localStorage.setItem(SUBMISSIONS_KEY, JSON.stringify(next));

  if (submission.status === 'graded') {
    addLocalNotification({
      kind: 'assignment',
      title: 'Assignment graded',
      message: `Marks released (${submission.marks ?? '—'}) for your submission.`,
      targetRoute: '/assignments',
    });
  }

  return next;
}
