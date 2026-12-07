import type { TutorChatMessage, TutorCitation, TutorContext } from '../types/domain';

export interface TutorAskResponse {
  ok: boolean;
  answer?: string;
  citations?: TutorCitation[];
  mode?: 'ai-assisted' | 'retrieval-only' | 'unavailable';
  quotaRemaining?: number | null;
  error?: string;
  statusCode?: number;
}

export async function askTutor(params: {
  message: string;
  context: TutorContext;
  history: TutorChatMessage[];
}): Promise<TutorAskResponse> {
  try {
    const response = await fetch('/api/tutor/ask', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: params.message,
        context: params.context,
        history: params.history
          .filter((m) => m.role !== 'system-error')
          .slice(-8)
          .map((m) => ({ role: m.role, content: m.content })),
      }),
    });

    const contentType = response.headers.get('content-type') ?? '';
    if (response.status === 429) {
      return {
        ok: false,
        statusCode: 429,
        mode: 'unavailable',
        error: 'Daily AI Tutor quota reached. Use your textbook pointers or escalate this question to Doubt Hub.',
      };
    }

    if (response.status === 503) {
      return {
        ok: false,
        statusCode: 503,
        mode: 'unavailable',
        error: 'AI Tutor service is currently disabled or unavailable on the server.',
      };
    }

    if (response.ok && contentType.includes('application/json')) {
      const data = (await response.json()) as {
        answer: string;
        citations?: TutorCitation[];
        mode?: 'ai-assisted' | 'retrieval-only';
        quota_remaining?: number | null;
      };
      return {
        ok: true,
        answer: data.answer,
        citations: data.citations ?? [],
        mode: data.mode ?? 'ai-assisted',
        quotaRemaining: data.quota_remaining ?? null,
      };
    }

    return {
      ok: false,
      statusCode: response.status,
      mode: 'unavailable',
      error: `AI Tutor endpoint (/api/tutor/ask) is not available yet (HTTP ${response.status}). No AI reply was generated.`,
    };
  } catch {
    return {
      ok: false,
      mode: 'unavailable',
      error: 'Could not reach the AI Tutor backend (/api/tutor/ask). No AI reply was generated.',
    };
  }
}

export async function submitTutorFeedback(params: {
  messageId: string;
  rating: 'up' | 'down';
  note?: string;
}): Promise<void> {
  try {
    await fetch('/api/tutor/feedback', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message_id: params.messageId,
        rating: params.rating,
        note: params.note ?? '',
      }),
    });
  } catch {
    // Feedback stays in local message state until backend endpoint is connected.
  }
}
