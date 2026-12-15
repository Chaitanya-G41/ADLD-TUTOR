import { apiFetch, readApiError } from '../api/http';
import type { TutorChatMessage, TutorCitation, TutorContext } from '../types/domain';

export interface TutorAskResponse {
  ok: boolean;
  messageId?: string;
  answer?: string;
  citations?: TutorCitation[];
  mode?: 'ai-assisted' | 'retrieval-only' | 'unavailable';
  isAIGenerated?: boolean;
  escalateToDoubtHub?: boolean;
  aiNotice?: string | null;
  quotaRemaining?: number | null;
  error?: string;
  statusCode?: number;
}

interface BackendTutorSource {
  source: string;
  topic?: string;
  text?: string;
}

interface BackendTutorAskPayload {
  message_id?: string;
  mode?: 'llm' | 'retrieval_only' | 'ai-assisted' | 'retrieval-only';
  reply?: string;
  answer?: string;
  confidence?: number;
  sources?: BackendTutorSource[];
  citations?: TutorCitation[];
  ai_generated?: boolean;
  ai_notice?: string | null;
  escalate_to_doubt_hub?: boolean;
  quota_remaining?: number | null;
}

function mapSourcesToCitations(
  sources: BackendTutorSource[] | undefined,
  legacyCitations: TutorCitation[] | undefined,
): TutorCitation[] {
  if (legacyCitations && legacyCitations.length > 0) {
    return legacyCitations;
  }
  if (!sources || sources.length === 0) return [];
  return sources.map((item) => ({
    title: item.source,
    section: item.topic,
    sourceType: item.source.startsWith('faq:')
      ? 'faculty-note'
      : item.source.toLowerCase().includes('lab')
        ? 'lab-manual'
        : item.source.toLowerCase().includes('givone') ||
            item.source.toLowerCase().includes('hamacher')
          ? 'textbook'
          : 'syllabus',
  }));
}

export async function askTutor(params: {
  message: string;
  context: TutorContext;
  history: TutorChatMessage[];
  hintLevel?: number;
}): Promise<TutorAskResponse> {
  try {
    const response = await apiFetch('/api/tutor/ask', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        topic: params.context.topicId ?? 'CS234AI',
        prompt: params.message,
        question_id: params.context.questionId ?? null,
        hint_level: params.hintLevel ?? 1,
      }),
    });

    const contentType = response.headers.get('content-type') ?? '';
    if (response.status === 401) {
      return {
        ok: false,
        statusCode: 401,
        mode: 'unavailable',
        error: 'Sign in with your @rvce.edu.in account to query the AI Tutor.',
      };
    }

    if (response.status === 403) {
      return {
        ok: false,
        statusCode: 403,
        mode: 'unavailable',
        error: await readApiError(
          response,
          'AI Tutor request was blocked (CSRF or permission check). Try refreshing your session.',
        ),
      };
    }

    if (response.status === 429) {
      return {
        ok: false,
        statusCode: 429,
        mode: 'unavailable',
        error:
          'Daily AI Tutor quota reached. Use your textbook pointers or escalate this question to Doubt Hub.',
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
      const data = (await response.json()) as BackendTutorAskPayload;
      const answerText = data.reply ?? data.answer ?? '';
      const mappedMode =
        data.mode === 'retrieval_only' || data.mode === 'retrieval-only'
          ? 'retrieval-only'
          : 'ai-assisted';

      return {
        ok: true,
        messageId: data.message_id,
        answer: answerText,
        citations: mapSourcesToCitations(data.sources, data.citations),
        mode: mappedMode,
        isAIGenerated: data.ai_generated ?? mappedMode !== 'retrieval-only',
        escalateToDoubtHub: Boolean(data.escalate_to_doubt_hub),
        aiNotice: data.ai_notice ?? null,
        quotaRemaining: data.quota_remaining ?? null,
      };
    }

    return {
      ok: false,
      statusCode: response.status,
      mode: 'unavailable',
      error: await readApiError(
        response,
        `AI Tutor endpoint (/api/tutor/ask) returned HTTP ${response.status}. No AI reply was generated.`,
      ),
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
}): Promise<{ ok: boolean; error?: string }> {
  if (!params.messageId || params.messageId.startsWith('ai-')) {
    return { ok: false };
  }
  try {
    const response = await apiFetch(
      `/api/tutor/messages/${encodeURIComponent(params.messageId)}/feedback`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          rating: params.rating,
          reason: params.note?.trim() ? params.note.trim() : null,
        }),
      },
    );
    if (!response.ok) {
      return { ok: false, error: await readApiError(response, 'Could not save feedback.') };
    }
    return { ok: true };
  } catch {
    return { ok: false };
  }
}
