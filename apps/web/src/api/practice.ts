import type {
  DueReviewItem,
  GradeVerdict,
  PracticeQuestion,
  QuestionKind,
  SimulatorSnapshot,
} from '../types/domain';
import { QUESTION_MISCONCEPTION_MAP } from '../content/questionMisconceptions';
import { apiFetch, readApiError } from './http';

function enrichQuestion(q: PracticeQuestion): PracticeQuestion {
  const mapped = q.misconceptionId ?? QUESTION_MISCONCEPTION_MAP[q.id];
  return mapped ? { ...q, misconceptionId: mapped } : q;
}

export interface QuestionFetchResult {
  questions: PracticeQuestion[];
  apiConnected: boolean;
  authenticated: boolean;
  error: string | null;
}

export interface BackendAttemptSummary {
  id: string;
  question_id: string;
  topic: string;
  correct: boolean;
  partial_credit: number;
  first_wrong_position: number | null;
  error_category: string | null;
  hints_used: number;
  created_at: string;
}

export interface AttemptSubmitResult {
  ok: boolean;
  verdict?: GradeVerdict & {
    attempt_id: string;
    mastery: number;
    next_review_at: string;
    escalate_to_doubt_hub: boolean;
  };
  error?: string;
}

export interface HintUnlockResult {
  ok: boolean;
  hint?: string;
  ai_generated?: boolean;
  escalate_to_doubt_hub?: boolean;
  error?: string;
}

export interface ExamStartResult {
  ok: boolean;
  exam_id?: string;
  started_at?: string;
  expires_at?: string;
  questions?: PracticeQuestion[];
  error?: string;
}

export interface ExamSubmitResult {
  ok: boolean;
  exam_id?: string;
  score?: number;
  total_questions?: number;
  mistakes?: {
    question_id: string;
    topic: string;
    your_answer: string | string[];
    error_category: string | null;
    first_wrong_position: number | null;
  }[];
  error?: string;
}

export async function fetchPublishedQuestions(
  topicId?: string,
): Promise<QuestionFetchResult> {
  const qs = topicId && topicId !== 'ALL' ? `?topic=${encodeURIComponent(topicId)}` : '';
  try {
    const authRes = await apiFetch(`/api/practice/questions${qs}`);
    const authCt = authRes.headers.get('content-type') ?? '';
    if (authRes.ok && authCt.includes('application/json')) {
      const questions = ((await authRes.json()) as PracticeQuestion[]).map(enrichQuestion);
      return { questions, apiConnected: true, authenticated: true, error: null };
    }

    // Fall back to public metadata endpoint when unauthenticated (still real backend data).
    const pubRes = await apiFetch('/api/questions');
    const pubCt = pubRes.headers.get('content-type') ?? '';
    if (pubRes.ok && pubCt.includes('application/json')) {
      const all = ((await pubRes.json()) as PracticeQuestion[]).map(enrichQuestion);
      const filtered =
        topicId && topicId !== 'ALL' ? all.filter((q) => q.topic === topicId) : all;
      return {
        questions: filtered,
        apiConnected: true,
        authenticated: false,
        error: null,
      };
    }

    return {
      questions: [],
      apiConnected: false,
      authenticated: false,
      error: await readApiError(pubRes, `Backend returned HTTP ${pubRes.status}.`),
    };
  } catch {
    return {
      questions: [],
      apiConnected: false,
      authenticated: false,
      error: 'Could not connect to FastAPI practice endpoints.',
    };
  }
}

export async function fetchUserAttempts(
  questionId?: string,
): Promise<BackendAttemptSummary[]> {
  try {
    const qs = questionId ? `?question_id=${encodeURIComponent(questionId)}` : '';
    const res = await apiFetch(`/api/practice/attempts${qs}`);
    const ct = res.headers.get('content-type') ?? '';
    if (res.ok && ct.includes('application/json')) {
      const data = (await res.json()) as { attempts?: BackendAttemptSummary[] };
      return data.attempts ?? [];
    }
  } catch {
    // Unauthenticated or offline.
  }
  return [];
}

export async function submitAttempt(params: {
  questionId: string;
  answer: string | string[];
  timeTakenSeconds?: number;
  snapshot?: SimulatorSnapshot | null;
}): Promise<AttemptSubmitResult> {
  try {
    const response = await apiFetch('/api/practice/attempts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        question_id: params.questionId,
        answer: params.answer,
        time_taken_seconds: params.timeTakenSeconds ?? 0,
        simulator_snapshot: params.snapshot ? params.snapshot.payload : null,
      }),
    });
    const ct = response.headers.get('content-type') ?? '';
    if (response.ok && ct.includes('application/json')) {
      const verdict = (await response.json()) as AttemptSubmitResult['verdict'];
      return { ok: true, verdict };
    }
    if (response.status === 401) {
      return {
        ok: false,
        error: 'Sign in with your @rvce.edu.in account to submit answers for grading.',
      };
    }
    return {
      ok: false,
      error: await readApiError(response, `Grading failed (HTTP ${response.status}).`),
    };
  } catch {
    return {
      ok: false,
      error: 'Could not reach server-side grading endpoint (/api/practice/attempts).',
    };
  }
}

export async function unlockHint(
  questionId: string,
  level: 1 | 2 | 3 | 4,
): Promise<HintUnlockResult> {
  try {
    const response = await apiFetch(
      `/api/practice/questions/${encodeURIComponent(questionId)}/hints/${level}`,
      { method: 'POST' },
    );
    const ct = response.headers.get('content-type') ?? '';
    if (response.ok && ct.includes('application/json')) {
      const data = (await response.json()) as {
        hint: string;
        ai_generated: boolean;
        escalate_to_doubt_hub: boolean;
      };
      return {
        ok: true,
        hint: data.hint,
        ai_generated: data.ai_generated,
        escalate_to_doubt_hub: data.escalate_to_doubt_hub,
      };
    }
    if (response.status === 401) {
      return { ok: false, error: 'Sign in to unlock progressive hints.' };
    }
    return {
      ok: false,
      error: await readApiError(response, `Could not unlock Level ${level} hint.`),
    };
  } catch {
    return { ok: false, error: 'Could not reach hint endpoint.' };
  }
}

export async function fetchMasteryAndReviews(): Promise<{
  mastery: Record<string, number>;
  due: DueReviewItem[];
}> {
  try {
    const [mRes, rRes] = await Promise.all([
      apiFetch('/api/practice/mastery'),
      apiFetch('/api/practice/reviews'),
    ]);
    const masteryData =
      mRes.ok && (mRes.headers.get('content-type') ?? '').includes('application/json')
        ? ((await mRes.json()) as { mastery?: Record<string, number> }).mastery ?? {}
        : {};
    const reviewData =
      rRes.ok && (rRes.headers.get('content-type') ?? '').includes('application/json')
        ? ((await rRes.json()) as { due?: DueReviewItem[] }).due ?? []
        : [];
    return { mastery: masteryData, due: reviewData };
  } catch {
    return { mastery: {}, due: [] };
  }
}

export async function startExamSession(
  durationMinutes = 15,
  limit = 10,
): Promise<ExamStartResult> {
  try {
    const response = await apiFetch('/api/practice/exam/start', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ duration_minutes: durationMinutes, limit }),
    });
    const ct = response.headers.get('content-type') ?? '';
    if (response.ok && ct.includes('application/json')) {
      const data = (await response.json()) as Omit<ExamStartResult, 'ok'>;
      return { ok: true, ...data };
    }
    return {
      ok: false,
      error: await readApiError(response, 'Could not start exam session.'),
    };
  } catch {
    return { ok: false, error: 'Could not reach /api/practice/exam/start.' };
  }
}

export async function submitExamSession(
  examId: string,
  answers: Record<string, string | string[]>,
): Promise<ExamSubmitResult> {
  try {
    const response = await apiFetch(
      `/api/practice/exam/${encodeURIComponent(examId)}/submit`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ answers }),
      },
    );
    const ct = response.headers.get('content-type') ?? '';
    if (response.ok && ct.includes('application/json')) {
      const data = (await response.json()) as Omit<ExamSubmitResult, 'ok'>;
      return { ok: true, ...data };
    }
    return {
      ok: false,
      error: await readApiError(response, 'Could not submit exam.'),
    };
  } catch {
    return { ok: false, error: 'Could not reach exam submission endpoint.' };
  }
}

// --- Authoritative Faculty Question Bank APIs ---

export async function fetchFacultyQuestions(): Promise<{
  questions: PracticeQuestion[];
  error: string | null;
}> {
  try {
    const response = await apiFetch('/api/faculty/questions');
    const ct = response.headers.get('content-type') ?? '';
    if (response.ok && ct.includes('application/json')) {
      return { questions: (await response.json()) as PracticeQuestion[], error: null };
    }
    return {
      questions: [],
      error: await readApiError(
        response,
        `Could not load faculty questions (HTTP ${response.status}).`,
      ),
    };
  } catch {
    return {
      questions: [],
      error: 'Could not reach /api/faculty/questions on the backend.',
    };
  }
}

function toStrictBackendQuestion(q: PracticeQuestion) {
  return {
    id: q.id,
    topic: q.topic,
    stem: q.stem,
    kind: q.kind,
    expected: q.expected ?? '',
    difficulty: q.difficulty,
    co: q.co,
    hints: q.hints ?? ['', '', '', ''],
    status: q.status,
    ai_generated: q.ai_generated,
    version: q.version,
  };
}

export async function saveFacultyQuestion(question: PracticeQuestion): Promise<{
  ok: boolean;
  question?: PracticeQuestion;
  error?: string;
}> {
  try {
    const response = await apiFetch('/api/faculty/questions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(toStrictBackendQuestion(question)),
    });
    const ct = response.headers.get('content-type') ?? '';
    if (response.ok && ct.includes('application/json')) {
      return { ok: true, question: (await response.json()) as PracticeQuestion };
    }
    return {
      ok: false,
      error: await readApiError(
        response,
        `Could not save question (HTTP ${response.status}).`,
      ),
    };
  } catch {
    return { ok: false, error: 'Could not reach POST /api/faculty/questions.' };
  }
}

export async function publishFacultyQuestion(
  questionId: string,
  clearAiFlag: boolean,
): Promise<{ ok: boolean; question?: PracticeQuestion; error?: string }> {
  try {
    const response = await apiFetch(
      `/api/faculty/questions/${encodeURIComponent(questionId)}/publish`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ clear_ai_flag: clearAiFlag }),
      },
    );
    const ct = response.headers.get('content-type') ?? '';
    if (response.ok && ct.includes('application/json')) {
      return { ok: true, question: (await response.json()) as PracticeQuestion };
    }
    return {
      ok: false,
      error: await readApiError(
        response,
        `Could not publish question (HTTP ${response.status}).`,
      ),
    };
  } catch {
    return { ok: false, error: 'Could not reach publish endpoint.' };
  }
}

export async function importFacultyCsv(csvText: string): Promise<{
  ok: boolean;
  imported?: number;
  ids?: string[];
  error?: string;
}> {
  try {
    const response = await apiFetch('/api/faculty/questions/import-csv', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ csv_text: csvText }),
    });
    const ct = response.headers.get('content-type') ?? '';
    if (response.ok && ct.includes('application/json')) {
      const data = (await response.json()) as { imported: number; ids: string[] };
      return { ok: true, ...data };
    }
    return {
      ok: false,
      error: await readApiError(response, 'CSV import failed.'),
    };
  } catch {
    return { ok: false, error: 'Could not reach CSV import endpoint.' };
  }
}

export function serializeToBackendJson(questions: PracticeQuestion[]): string {
  return JSON.stringify(questions.map(toStrictBackendQuestion), null, 2);
}

/**
 * Pure local self-check helper used only by Pre-Lab Passport interactive truth-table exercises.
 */
function normalizeScalar(kind: QuestionKind, value: string): string | number {
  const text = value.trim();
  if (kind === 'binary' || kind === 'hex') {
    const clean = text.replace(/\s+/g, '').toLowerCase();
    const prefix = kind === 'binary' ? '0b' : '0x';
    const body = clean.startsWith(prefix) ? clean.slice(2) : clean;
    const valid = kind === 'binary' ? /^[01]+$/ : /^[0-9a-f]+$/;
    if (!valid.test(body)) throw new Error('Invalid digits');
    return parseInt(body, kind === 'binary' ? 2 : 16);
  }
  if (kind === 'numeric') {
    if (!text || Number.isNaN(Number(text)) || !Number.isFinite(Number(text))) {
      throw new Error('Invalid number');
    }
    return Number(text);
  }
  return text.replace(/\s+/g, ' ').toLowerCase();
}

export function gradeQuestionLocally(
  question: PracticeQuestion,
  answer: string | string[],
): GradeVerdict {
  const expected = question.expected;
  if (expected === undefined) {
    return {
      correct: false,
      partial_credit: 0,
      first_wrong_position: null,
      error_category: 'answer_key_server_only',
    };
  }
  if (question.kind === 'trace') {
    if (!Array.isArray(expected) || !Array.isArray(answer)) {
      return {
        correct: false,
        partial_credit: 0,
        first_wrong_position: 0,
        error_category: 'invalid_format',
      };
    }
    const maxLen = Math.max(expected.length, answer.length, 1);
    let matched = 0;
    let firstWrong: number | null = null;
    for (let i = 0; i < Math.max(expected.length, answer.length); i++) {
      const a = (expected[i] ?? '').trim().toLowerCase();
      const b = (answer[i] ?? '').trim().toLowerCase();
      if (i < expected.length && i < answer.length && a === b) {
        matched += 1;
      } else if (firstWrong === null) {
        firstWrong = i;
      }
    }
    const correct = firstWrong === null;
    return {
      correct,
      partial_credit: matched / maxLen,
      first_wrong_position: firstWrong,
      error_category: correct ? null : 'trace_mismatch',
    };
  }
  if (Array.isArray(expected) || Array.isArray(answer)) {
    return {
      correct: false,
      partial_credit: 0,
      first_wrong_position: null,
      error_category: 'invalid_format',
    };
  }
  try {
    const left = normalizeScalar(question.kind, expected);
    const right = normalizeScalar(question.kind, answer);
    const correct = left === right;
    return {
      correct,
      partial_credit: correct ? 1 : 0,
      first_wrong_position: null,
      error_category: correct ? null : 'value_mismatch',
    };
  } catch {
    return {
      correct: false,
      partial_credit: 0,
      first_wrong_position: null,
      error_category: 'invalid_format',
    };
  }
}
