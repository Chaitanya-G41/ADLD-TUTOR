import type {
  AITutorReviewItem,
  PilotFeedbackNote,
  PilotMetricsData,
} from '../types/domain';

const AI_REVIEWS_KEY = 'adld_ai_tutor_faculty_reviews_v1';
const PILOT_FEEDBACK_KEY = 'adld_pilot_feedback_v1';

export function createEmptyPilotMetrics(): PilotMetricsData {
  return {
    source: 'empty',
    targetRange: '30–50 junior students',
    onboardedStudents: 0,
    activeUsers: 0,
    questionsAttempted: 0,
    practiceCompletionPercent: null,
    doubtsPosted: 0,
    doubtsResolved: 0,
    aiTutorQueries: 0,
    preLabCompleted: 0,
    labNotebookEntries: 0,
  };
}

export async function fetchPilotMetrics(): Promise<PilotMetricsData> {
  try {
    const response = await fetch('/api/faculty/pilot-metrics', {
      credentials: 'include',
    });
    const ct = response.headers.get('content-type') ?? '';
    if (response.ok && ct.includes('application/json')) {
      const payload = (await response.json()) as PilotMetricsData;
      return { ...payload, source: 'api' };
    }
  } catch {
    // Backend pilot metrics endpoint lives on Chaitanya's track.
  }
  return createEmptyPilotMetrics();
}

export async function fetchAITutorReviews(): Promise<{
  items: AITutorReviewItem[];
  fromBackend: boolean;
}> {
  try {
    const response = await fetch('/api/faculty/ai-review', {
      credentials: 'include',
    });
    const ct = response.headers.get('content-type') ?? '';
    if (response.ok && ct.includes('application/json')) {
      const items = (await response.json()) as AITutorReviewItem[];
      return { items, fromBackend: true };
    }
  } catch {
    // Backend AI review endpoint lives on Chaitanya's track.
  }

  const raw = localStorage.getItem(AI_REVIEWS_KEY);
  if (!raw) return { items: [], fromBackend: false };
  try {
    return { items: JSON.parse(raw) as AITutorReviewItem[], fromBackend: false };
  } catch {
    return { items: [], fromBackend: false };
  }
}

export async function saveAITutorReview(
  updated: AITutorReviewItem,
): Promise<AITutorReviewItem[]> {
  try {
    await fetch(`/api/faculty/ai-review/${encodeURIComponent(updated.responseId)}`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(updated),
    });
  } catch {
    // Local fallback below.
  }

  const raw = localStorage.getItem(AI_REVIEWS_KEY);
  const current: AITutorReviewItem[] = raw ? (JSON.parse(raw) as AITutorReviewItem[]) : [];
  const exists = current.some((i) => i.responseId === updated.responseId);
  const next = exists
    ? current.map((i) => (i.responseId === updated.responseId ? updated : i))
    : [updated, ...current];
  localStorage.setItem(AI_REVIEWS_KEY, JSON.stringify(next));
  return next;
}

export function fetchPilotFeedbackNotes(): PilotFeedbackNote[] {
  const raw = localStorage.getItem(PILOT_FEEDBACK_KEY);
  if (!raw) return [];
  try {
    return JSON.parse(raw) as PilotFeedbackNote[];
  } catch {
    return [];
  }
}

export function addPilotFeedbackNote(
  note: PilotFeedbackNote,
): PilotFeedbackNote[] {
  const next = [note, ...fetchPilotFeedbackNotes()];
  localStorage.setItem(PILOT_FEEDBACK_KEY, JSON.stringify(next));
  return next;
}
