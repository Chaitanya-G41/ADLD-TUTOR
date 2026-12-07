import type {
  COAttainmentRecord,
  CourseOutcome,
  FacultyInsightsData,
  InsightsFilters,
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

  try {
    const response = await fetch(`/api/faculty/insights?${params.toString()}`, {
      credentials: 'include',
    });
    const ct = response.headers.get('content-type') ?? '';
    if (response.ok && ct.includes('application/json')) {
      const payload = (await response.json()) as FacultyInsightsData;
      return { data: { ...payload, source: 'api' }, error: null };
    }
    if (response.status === 403) {
      return {
        data: createEmptyInsightsData(),
        error: 'Access denied (403): Faculty or Admin role required by backend.',
      };
    }
  } catch {
    // Backend analytics endpoint lives on Chaitanya's Phase 4 track.
  }

  return { data: createEmptyInsightsData(), error: null };
}

/**
 * Clearly labeled demo dataset for UI verification only.
 * Never loaded automatically and never presented as actual RVCE class data.
 */
export function createDemoPreviewInsights(): FacultyInsightsData {
  return {
    source: 'demo-preview',
    enrolledStudents: 42,
    activeStudents: 36,
    totalQuestionsAttempted: 418,
    overallMasteryPercent: 68,
    averageAssessmentScore: 71,
    recentActivity: [
      {
        id: 'act-1',
        summary: 'Preview sample: 12 practice checks submitted on Booth & IEEE 754',
        topicId: 'U1-BOOTH',
        section: 'CD',
        timestamp: new Date().toISOString(),
      },
      {
        id: 'act-2',
        summary: 'Preview sample: 7483 carry subtraction misconception flagged in Sec CSE',
        topicId: 'U2-ADDERS',
        section: 'CSE',
        timestamp: new Date(Date.now() - 3600_000).toISOString(),
      },
    ],
    heatmapCells: [
      {
        topicId: 'U2-ADDERS',
        unit: 2,
        misconceptionId: '7483-inverted-carry',
        affectedStudents: 18,
        totalAttemptedStudents: 36,
        percentage: 50,
        severity: 'high',
        questionIds: ['U2-ADDERS-001', 'U2-ADDERS-004'],
      },
      {
        topicId: 'U2-COMBINATIONAL',
        unit: 2,
        misconceptionId: '7447-active-low',
        affectedStudents: 13,
        totalAttemptedStudents: 35,
        percentage: 37,
        severity: 'medium',
        questionIds: ['U2-COMBINATIONAL-002'],
      },
      {
        topicId: 'U1-BOOTH',
        unit: 1,
        misconceptionId: 'booth-sign-extension',
        affectedStudents: 15,
        totalAttemptedStudents: 36,
        percentage: 42,
        severity: 'high',
        questionIds: ['U1-BOOTH-001', 'U1-BOOTH-003'],
      },
      {
        topicId: 'U1-IEEE754',
        unit: 1,
        misconceptionId: 'ieee754-bias-hidden-bit',
        affectedStudents: 11,
        totalAttemptedStudents: 34,
        percentage: 32,
        severity: 'medium',
        questionIds: ['U1-IEEE754-001'],
      },
      {
        topicId: 'U1-KMAP',
        unit: 1,
        misconceptionId: 'kmap-wrap-around',
        affectedStudents: 7,
        totalAttemptedStudents: 35,
        percentage: 20,
        severity: 'low',
        questionIds: ['U1-KMAP-002'],
      },
      {
        topicId: 'U3-RING-JOHNSON',
        unit: 3,
        misconceptionId: 'johnson-unused-states',
        affectedStudents: 9,
        totalAttemptedStudents: 30,
        percentage: 30,
        severity: 'medium',
        questionIds: ['U3-RING-JOHNSON-001'],
      },
    ],
    coRecords: [
      {
        co: 'CO1',
        unitNumbers: [1],
        contributingTopics: ['U1-SIGNED', 'U1-BOOTH', 'U1-IEEE754', 'U1-KMAP'],
        questionCount: 14,
        studentScores: [82, 74, 65, 58, 49, 71, 88, 61, 55, 79],
        averageScore: 68,
      },
      {
        co: 'CO2',
        unitNumbers: [2],
        contributingTopics: ['U2-ADDERS', 'U2-COMBINATIONAL', 'U2-REGISTERS'],
        questionCount: 12,
        studentScores: [76, 63, 52, 69, 84, 72, 45, 67, 73, 60],
        averageScore: 66,
      },
      {
        co: 'CO3',
        unitNumbers: [3],
        contributingTopics: ['U3-COUNTERS', 'U3-RING-JOHNSON'],
        questionCount: 8,
        studentScores: [79, 81, 68, 72, 64, 59, 85, 75, 62, 70],
        averageScore: 72,
      },
      {
        co: 'CO4',
        unitNumbers: [4],
        contributingTopics: ['U4-ADDRESSING', 'U4-PIPELINING'],
        questionCount: 5,
        studentScores: [64, 58, 70, 62, 51, 68, 74, 59],
        averageScore: 63,
      },
      {
        co: 'CO5',
        unitNumbers: [5],
        contributingTopics: ['U5-CACHE', 'U5-INTERRUPTS-DMA'],
        questionCount: 4,
        studentScores: [60, 72, 54, 66, 61, 69],
        averageScore: 64,
      },
    ],
    students: [
      {
        userId: 'demo-stu-1',
        name: 'Sample Student A (Demo)',
        email: 'sample.a@rvce.edu.in',
        section: 'CD',
        questionsAttempted: 18,
        correctAttempts: 13,
        incorrectAttempts: 5,
        hintUsageCount: 7,
        repeatedMisconceptionIds: ['7483-inverted-carry', 'booth-sign-extension'],
        topicMastery: { 'U1-BOOTH': 65, 'U2-ADDERS': 58, 'U3-RING-JOHNSON': 88 },
        lastPracticeAt: new Date().toISOString(),
        labNotebookCompleted: 3,
        preLabCompleted: 4,
      },
      {
        userId: 'demo-stu-2',
        name: 'Sample Student B (Demo)',
        email: 'sample.b@rvce.edu.in',
        section: 'CSE',
        questionsAttempted: 14,
        correctAttempts: 7,
        incorrectAttempts: 7,
        hintUsageCount: 11,
        repeatedMisconceptionIds: ['7447-active-low', 'ieee754-bias-hidden-bit'],
        topicMastery: { 'U1-IEEE754': 45, 'U2-COMBINATIONAL': 50, 'U2-REGISTERS': 70 },
        lastPracticeAt: new Date(Date.now() - 86400_000).toISOString(),
        labNotebookCompleted: 2,
        preLabCompleted: 2,
      },
    ],
  };
}
