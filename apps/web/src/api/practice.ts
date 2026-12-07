import type {
  GradeVerdict,
  PracticeQuestion,
  QuestionKind,
  QuestionProgressState,
  TopicMasteryRecord,
} from '../types/domain';

const FACULTY_QUESTIONS_KEY = 'adld_faculty_questions_v1';
const MASTERY_KEY = 'adld_topic_mastery_v1';
const PROGRESS_KEY = 'adld_question_progress_v1';

function readJson<T>(storage: Storage, key: string, fallback: T): T {
  const raw = storage.getItem(key);
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function getStoredFacultyQuestions(): PracticeQuestion[] {
  return readJson<PracticeQuestion[]>(localStorage, FACULTY_QUESTIONS_KEY, []);
}

export function saveStoredFacultyQuestions(questions: PracticeQuestion[]): void {
  localStorage.setItem(FACULTY_QUESTIONS_KEY, JSON.stringify(questions));
}

export interface QuestionFetchResult {
  questions: PracticeQuestion[];
  apiConnected: boolean;
  apiCount: number;
  localPublishedCount: number;
}

export async function fetchPublishedQuestions(topicId?: string): Promise<QuestionFetchResult> {
  let remote: PracticeQuestion[] = [];
  let apiConnected = false;
  try {
    const response = await fetch('/api/questions');
    const contentType = response.headers.get('content-type') ?? '';
    if (response.ok && contentType.includes('application/json')) {
      remote = (await response.json()) as PracticeQuestion[];
      apiConnected = true;
    }
  } catch {
    // Fall back cleanly when backend API is offline.
  }

  const localPublished = getStoredFacultyQuestions().filter((q) => q.status === 'published');
  const mergedMap = new Map<string, PracticeQuestion>();
  for (const q of [...remote, ...localPublished]) {
    mergedMap.set(q.id, q);
  }
  const merged = Array.from(mergedMap.values());
  const filtered = topicId ? merged.filter((q) => q.topic === topicId) : merged;
  return {
    questions: filtered,
    apiConnected,
    apiCount: remote.length,
    localPublishedCount: localPublished.length,
  };
}

export function getProgressMap(): Record<string, QuestionProgressState> {
  return readJson<Record<string, QuestionProgressState>>(localStorage, PROGRESS_KEY, {});
}

export function saveProgressMap(map: Record<string, QuestionProgressState>): void {
  localStorage.setItem(PROGRESS_KEY, JSON.stringify(map));
}

export function getMasteryMap(): Record<string, TopicMasteryRecord> {
  return readJson<Record<string, TopicMasteryRecord>>(localStorage, MASTERY_KEY, {});
}

export function updateTopicMastery(topicId: string, correct: boolean): Record<string, TopicMasteryRecord> {
  const map = getMasteryMap();
  const prev = map[topicId] ?? {
    topicId,
    attempts: 0,
    correct: 0,
    score: 0,
    intervalDays: 2 as const,
    nextReviewAt: new Date().toISOString(),
    lastAttemptAt: new Date().toISOString(),
  };

  const attempts = prev.attempts + 1;
  const correctCount = prev.correct + (correct ? 1 : 0);
  const score = Math.round((correctCount / attempts) * 100);
  const intervalDays: 2 | 5 | 10 = !correct
    ? 2
    : prev.intervalDays === 2
      ? 5
      : 10;

  const nextDate = new Date();
  nextDate.setDate(nextDate.getDate() + intervalDays);

  map[topicId] = {
    topicId,
    attempts,
    correct: correctCount,
    score,
    intervalDays,
    nextReviewAt: nextDate.toISOString(),
    lastAttemptAt: new Date().toISOString(),
  };

  localStorage.setItem(MASTERY_KEY, JSON.stringify(map));
  return map;
}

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
      misconception_id: correct ? null : question.misconceptionId ?? null,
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
      misconception_id: correct ? null : question.misconceptionId ?? null,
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

export async function submitAttempt(
  question: PracticeQuestion,
  answer: string | string[],
): Promise<GradeVerdict> {
  try {
    const response = await fetch('/api/practice/attempt', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ question_id: question.id, answer }),
    });
    const contentType = response.headers.get('content-type') ?? '';
    if (response.ok && contentType.includes('application/json')) {
      return (await response.json()) as GradeVerdict;
    }
  } catch {
    // Backend grading endpoint lives on Chaitanya's track; use deterministic preview grader when testing local questions.
  }

  return gradeQuestionLocally(question, answer);
}

/**
 * Preview-only sample set covering all 5 question renderers and core misconception cards.
 * Never written to content/seed/questions.json.
 */
export function createPreviewPracticeSet(): PracticeQuestion[] {
  return [
    {
      id: 'U1-IEEE754-PREV1',
      topic: 'U1-IEEE754',
      stem: 'Convert decimal -6.5 into 32-bit IEEE 754 single-precision hexadecimal.',
      kind: 'hex',
      expected: 'C0D00000',
      difficulty: 2,
      co: 'CO1',
      hints: [
        'Write 6.5 in binary normalized form first.',
        'Sign = 1 for negative; biased exponent E = true_exp + 127.',
        '6.5 = 110.1₂ = 1.101 × 2², so E = 129 (10000001) and fraction = 101000...0.',
        'Combine S(1) | E(10000001) | F(101000...0) = 1100 0000 1101 0000 0000 0000 0000 0000 = 0xC0D00000.',
      ],
      status: 'published',
      ai_generated: false,
      version: 1,
      uiFormat: 'standard',
      misconceptionId: 'ieee754-bias-hidden-bit',
    },
    {
      id: 'U2-ADDERS-PREV2',
      topic: 'U2-ADDERS',
      stem: 'On an IC 7483 configured for 4-bit 2’s complement subtraction (A + ~B + 1), you compute 4 - 6. What is the carry-out Cout?',
      kind: 'choice',
      expected: 'Cout = 0 (borrow occurred; 4-bit sum is 1110 = -2)',
      difficulty: 1,
      co: 'CO2',
      choices: [
        'Cout = 1 (overflow)',
        'Cout = 0 (borrow occurred; 4-bit sum is 1110 = -2)',
        'Cout = 1 (result is positive)',
        'Cout = 0 (result is +2)',
      ],
      hints: [
        'Express 4 and ~6 in 4-bit binary and add C0 = 1.',
        'In 2’s complement subtraction A - B = A + ~B + 1, Cout = 1 only when A >= B.',
        '0100 + 1001 + 1 = 1110 with no carry out of the 4th bit.',
        'Because 4 < 6, the unsigned sum is 14 (1110), so Cout = 0 and 1110 represents -2.',
      ],
      status: 'published',
      ai_generated: false,
      version: 1,
      uiFormat: 'mcq',
      misconceptionId: '7483-inverted-carry',
    },
    {
      id: 'U2-COMBINATIONAL-PREV3',
      topic: 'U2-COMBINATIONAL',
      stem: 'Complete the active-LOW segment-g output column of an IC 7447 BCD-to-7-segment decoder for BCD digits 0, 1, 2, 3 (0 lights the segment, 1 turns it OFF).',
      kind: 'trace',
      expected: ['1', '1', '0', '0'],
      difficulty: 2,
      co: 'CO2',
      uiFormat: 'truth_table',
      truthTable: {
        inputs: ['D', 'C', 'B', 'A'],
        outputLabel: 'g (active-LOW)',
        rows: [
          ['0', '0', '0', '0'],
          ['0', '0', '0', '1'],
          ['0', '0', '1', '0'],
          ['0', '0', '1', '1'],
        ],
      },
      hints: [
        'Recall that segment g is the horizontal middle bar of the 7-segment digit.',
        'On a 7447 common-anode driver, 0 = segment ON and 1 = segment OFF.',
        'Digits 0 and 1 leave the middle bar OFF (1), while 2 and 3 light the middle bar (0).',
        'For BCD 0..3, active-LOW output g is [1, 1, 0, 0].',
      ],
      status: 'published',
      ai_generated: false,
      version: 1,
      misconceptionId: '7447-active-low',
    },
    {
      id: 'U1-KMAP-PREV4',
      topic: 'U1-KMAP',
      stem: 'Group the 1-cells on the 4-variable K-map for F(A,B,C,D) = Σm(0, 2, 8, 10) and enter the minimized SOP expression.',
      kind: 'choice',
      expected: "B'D'",
      difficulty: 2,
      co: 'CO1',
      uiFormat: 'kmap',
      kmap: {
        variables: ['A', 'B', 'C', 'D'],
        minterms: [0, 2, 8, 10],
        dontCares: [],
      },
      choices: ["B'D'", "A'C'", "BD", "A'B' + CD'"],
      hints: [
        'Locate m0, m2, m8, and m10 on the 4x4 Gray-code map.',
        'All four corners of a 4-variable K-map are mutually adjacent via wrap-around.',
        'Across {0000, 0010, 1000, 1010}, A and C change, while B=0 and D=0 remain constant.',
        "The four corners form one quad, minimizing directly to B'D'.",
      ],
      status: 'published',
      ai_generated: false,
      version: 1,
      misconceptionId: 'kmap-wrap-around',
    },
    {
      id: 'U3-RING-JOHNSON-PREV5',
      topic: 'U3-RING-JOHNSON',
      stem: 'Predict the next 4 states (Clock 1 to Clock 4) of a 4-bit right-shift Johnson counter starting at 0000 (feedback ~Q0 -> Q3).',
      kind: 'trace',
      expected: ['1000', '1100', '1110', '1111'],
      difficulty: 2,
      co: 'CO3',
      uiFormat: 'trace',
      traceLabels: ['Clock 1', 'Clock 2', 'Clock 3', 'Clock 4'],
      hints: [
        'In right-shift mode, bits shift Q3 -> Q2 -> Q1 -> Q0 on each clock.',
        'For a Johnson counter shifting right, the complement of Q0 (~Q0) enters Q3.',
        'At Clock 0 (0000), Q0=0 so ~Q0=1 enters Q3 -> 1000; next Q0=0 -> 1100.',
        'Sequence from Clock 1 to 4 is: 1000, 1100, 1110, 1111.',
      ],
      status: 'published',
      ai_generated: false,
      version: 1,
      misconceptionId: 'johnson-unused-states',
    },
  ];
}

export function serializeToBackendJson(questions: PracticeQuestion[]): string {
  const cleaned = questions.map((q) => ({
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
  }));
  return JSON.stringify(cleaned, null, 2);
}
