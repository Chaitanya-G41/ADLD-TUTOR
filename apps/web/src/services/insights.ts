import { apiFetch, readApiError } from '../api/http';
import { findTopic, misconceptions } from '../content';
import type {
  COAttainmentRecord,
  CourseOutcome,
  FacultyInsightsData,
  HintUsageMetric,
  InsightsFilters,
  MisconceptionCellMetric,
  WeakestTopicMetric,
} from '../types/domain';

const EMPTY_CO: COAttainmentRecord[] = (
  ['CO1', 'CO2', 'CO3', 'CO4', 'CO5'] as CourseOutcome[]
).map((co, idx) => ({
  co,
  unitNumbers: [idx + 1],
  contributingTopics: [],
  questionCount: 0,
  studentScores: [],
  averageScore: 0,
}));

export function createEmptyInsightsData(): FacultyInsightsData {
  return {
    source: 'empty',
    enrolledStudents: 0,
    activeStudents: 0,
    totalQuestionsAttempted: 0,
    overallMasteryPercent: null,
    averageAssessmentScore: null,
    recentActivity: [],
    heatmapCells: [],
    coRecords: EMPTY_CO,
    students: [],
  };
}

interface BackendInsightsPayload {
  section?: string | null;
  weakest_topics?: WeakestTopicMetric[];
  misconception_heatmap?: Array<{
    question_id: string;
    error_category: string;
    count: number;
  }>;
  hint_usage_by_topic?: HintUsageMetric[];
  doubt_volume_by_topic?: Record<string, number>;
  // Richer shape if backend sends full fields directly
  enrolledStudents?: number;
  activeStudents?: number;
  totalQuestionsAttempted?: number;
  overallMasteryPercent?: number | null;
  averageAssessmentScore?: number | null;
  recentActivity?: FacultyInsightsData['recentActivity'];
  heatmapCells?: MisconceptionCellMetric[];
  coRecords?: COAttainmentRecord[];
  students?: FacultyInsightsData['students'];
}

interface BackendCoAttainmentPayload {
  report?: Array<{
    co: CourseOutcome;
    attempts: number;
    attainment_percent: number;
  }>;
}

export interface StudentDrilldownApiResult {
  ok: boolean;
  error?: string;
  student?: {
    id: string;
    name: string;
    email: string;
    section: string | null;
  };
  mastery?: Record<string, number>;
  attempts_count?: number;
  named_threads?: Array<{
    id: string;
    topic: string;
    title: string;
    state: string;
  }>;
}

function adaptBackendInsights(
  payload: BackendInsightsPayload,
  coPayload: BackendCoAttainmentPayload | null,
): FacultyInsightsData {
  if (Array.isArray(payload.heatmapCells) && Array.isArray(payload.coRecords)) {
    return {
      source: 'api',
      enrolledStudents: payload.enrolledStudents ?? 0,
      activeStudents: payload.activeStudents ?? 0,
      totalQuestionsAttempted: payload.totalQuestionsAttempted ?? 0,
      overallMasteryPercent: payload.overallMasteryPercent ?? null,
      averageAssessmentScore: payload.averageAssessmentScore ?? null,
      recentActivity: payload.recentActivity ?? [],
      heatmapCells: payload.heatmapCells,
      coRecords: payload.coRecords,
      students: payload.students ?? [],
      weakestTopics: payload.weakest_topics,
      hintUsageByTopic: payload.hint_usage_by_topic,
      doubtVolumeByTopic: payload.doubt_volume_by_topic,
    };
  }

  const weakest = payload.weakest_topics ?? [];
  const totalAttempts = weakest.reduce((sum, item) => sum + item.attempts, 0);
  const weightedCorrect = weakest.reduce(
    (sum, item) => sum + (item.accuracy / 100) * item.attempts,
    0,
  );
  const overallAcc =
    totalAttempts > 0 ? Math.round((weightedCorrect / totalAttempts) * 100) : null;

  const heatmapCells: MisconceptionCellMetric[] = (
    payload.misconception_heatmap ?? []
  ).map((cell) => {
    const knownCard =
      misconceptions.find((m) => m.id === cell.error_category) ??
      misconceptions.find((m) => cell.question_id.startsWith(m.topicId));
    const topicId = knownCard?.topicId ?? cell.question_id;
    const unit = findTopic(topicId)?.unit.unit ?? 1;
    const pct = totalAttempts > 0 ? Math.min(100, Math.round((cell.count / totalAttempts) * 100)) : 0;
    return {
      topicId,
      unit,
      misconceptionId: knownCard?.id ?? cell.error_category,
      affectedStudents: cell.count,
      totalAttemptedStudents: Math.max(cell.count, totalAttempts),
      percentage: pct,
      severity: pct >= 35 ? 'high' : pct >= 15 ? 'medium' : 'low',
      questionIds: [cell.question_id],
    };
  });

  const coMap = new Map(
    (coPayload?.report ?? []).map((item) => [item.co, item]),
  );
  const coRecords: COAttainmentRecord[] = (
    ['CO1', 'CO2', 'CO3', 'CO4', 'CO5'] as CourseOutcome[]
  ).map((co, idx) => {
    const entry = coMap.get(co);
    const pct = entry?.attainment_percent ?? 0;
    const attempts = entry?.attempts ?? 0;
    return {
      co,
      unitNumbers: [idx + 1],
      contributingTopics: [],
      questionCount: attempts,
      studentScores: attempts > 0 ? [Math.round(pct)] : [],
      averageScore: Math.round(pct),
    };
  });

  return {
    source: 'api',
    enrolledStudents: payload.enrolledStudents ?? 0,
    activeStudents: payload.activeStudents ?? 0,
    totalQuestionsAttempted: totalAttempts,
    overallMasteryPercent: overallAcc,
    averageAssessmentScore: overallAcc,
    recentActivity: [],
    heatmapCells,
    coRecords,
    students: [],
    weakestTopics: weakest,
    hintUsageByTopic: payload.hint_usage_by_topic ?? [],
    doubtVolumeByTopic: payload.doubt_volume_by_topic ?? {},
  };
}

export async function fetchFacultyInsights(
  filters: InsightsFilters,
): Promise<{ data: FacultyInsightsData; error: string | null }> {
  const params = new URLSearchParams();
  if (filters.unit !== 'ALL') params.set('unit', String(filters.unit));
  if (filters.topicId !== 'ALL') params.set('topic_id', filters.topicId);
  if (filters.section !== 'ALL') params.set('section', filters.section);
  if (filters.dateFrom) params.set('date_from', filters.dateFrom);
  if (filters.dateTo) params.set('date_to', filters.dateTo);
  if (filters.assessmentType !== 'ALL') {
    params.set('assessment_type', filters.assessmentType);
  }

  const coParams = new URLSearchParams();
  if (filters.section !== 'ALL') coParams.set('section', filters.section);

  try {
    const [insightsRes, coRes] = await Promise.all([
      apiFetch(`/api/faculty/insights?${params.toString()}`),
      apiFetch(`/api/faculty/co-attainment?${coParams.toString()}`).catch(() => null),
    ]);

    if (insightsRes.status === 403 || insightsRes.status === 401) {
      return {
        data: createEmptyInsightsData(),
        error: await readApiError(
          insightsRes,
          'Access denied: Faculty or Admin role required by backend.',
        ),
      };
    }

    const ct = insightsRes.headers.get('content-type') ?? '';
    if (insightsRes.ok && ct.includes('application/json')) {
      const payload = (await insightsRes.json()) as BackendInsightsPayload;
      let coPayload: BackendCoAttainmentPayload | null = null;
      if (coRes && coRes.ok) {
        const coCt = coRes.headers.get('content-type') ?? '';
        if (coCt.includes('application/json')) {
          coPayload = (await coRes.json()) as BackendCoAttainmentPayload;
        }
      }
      return { data: adaptBackendInsights(payload, coPayload), error: null };
    }
  } catch {
    // Backend unavailable; return clean empty state.
  }

  return { data: createEmptyInsightsData(), error: null };
}

export async function fetchStudentDrilldown(
  studentId: string,
): Promise<StudentDrilldownApiResult> {
  const clean = studentId.trim();
  if (!clean) return { ok: false, error: 'Enter a student ID.' };
  try {
    const response = await apiFetch(
      `/api/faculty/insights/students/${encodeURIComponent(clean)}`,
    );
    const ct = response.headers.get('content-type') ?? '';
    if (!response.ok || !ct.includes('application/json')) {
      return {
        ok: false,
        error: await readApiError(
          response,
          `Could not fetch student drill-down (HTTP ${response.status}).`,
        ),
      };
    }
    const data = (await response.json()) as Omit<StudentDrilldownApiResult, 'ok'>;
    return { ok: true, ...data };
  } catch {
    return { ok: false, error: 'Could not reach student drill-down endpoint.' };
  }
}

export async function downloadCoAttainmentCsv(section?: string): Promise<boolean> {
  const qs =
    section && section !== 'ALL' ? `?section=${encodeURIComponent(section)}` : '';
  try {
    const response = await apiFetch(`/api/faculty/co-attainment.csv${qs}`);
    if (!response.ok) return false;
    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'co-attainment.csv';
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    return true;
  } catch {
    return false;
  }
}
