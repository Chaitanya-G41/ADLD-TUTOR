export type UserRole = 'student' | 'ta' | 'faculty' | 'admin';

export interface AuthSession {
  userId: string;
  email: string;
  name: string;
  role: UserRole;
  section: string | null;
  needsOnboarding: boolean;
  needsTotp: boolean;
  totpVerified: boolean;
}

export interface ReadingPointer {
  book: 'Givone' | 'Hamacher';
  section: string;
  label: string;
}

export interface SyllabusTopic {
  id: string;
  title: string;
  co: 'CO1' | 'CO2' | 'CO3' | 'CO4' | 'CO5';
  hours: number | null;
  simulatorId: string | null;
  primaryBook?: 'Givone' | 'Hamacher';
  readingsStatus: 'verified' | 'pending_verification';
  readings: ReadingPointer[];
}

export interface SyllabusUnit {
  unit: number;
  title: string;
  co: 'CO1' | 'CO2' | 'CO3' | 'CO4' | 'CO5';
  hours: number | null;
  topics: SyllabusTopic[];
}

export interface SyllabusData {
  course: string;
  title: string;
  institution: string;
  lectureHours?: number;
  labHours?: number;
  hoursNote?: string;
  units: SyllabusUnit[];
}

export interface VideoChapter {
  time: string;
  seconds: number;
  label: string;
}

export interface YouTubeSource {
  id: string;
  handle: string;
  url: string;
  channel_id: string | null;
  status: string;
  publication_policy: string;
}

export interface VideoQueueItem {
  id: string;
  sourceId: string;
  youtubeVideoId: string | null;
  title: string;
  publishedAt: string;
  suggestedTopicId: string;
  assignedTopicIds: string[];
  confidence: number;
  assignedTopicId: string;
  status: 'pending_review' | 'published' | 'rejected';
  chapters: VideoChapter[];
}

export type TopicStep = 'learn' | 'try' | 'predict' | 'practice' | 'doubts';

export type QuestionKind = 'binary' | 'hex' | 'numeric' | 'choice' | 'trace';
export type QuestionRendererKind = 'standard' | 'mcq' | 'truth_table' | 'kmap' | 'trace';
export type CourseOutcome = 'CO1' | 'CO2' | 'CO3' | 'CO4' | 'CO5';

export interface TruthTableSpec {
  inputs: string[];
  outputLabel: string;
  rows: string[][];
}

export interface KMapSpec {
  variables: string[];
  minterms: number[];
  dontCares: number[];
}

export interface PracticeQuestion {
  id: string;
  topic: string;
  stem: string;
  kind: QuestionKind;
  expected?: string | string[];
  difficulty: 1 | 2 | 3;
  co: CourseOutcome;
  hints?: [string, string, string, string];
  status: 'draft' | 'published';
  ai_generated: boolean;
  ai_reviewed?: boolean;
  version: number;
  uiFormat?: QuestionRendererKind;
  choices?: string[];
  truthTable?: TruthTableSpec;
  kmap?: KMapSpec;
  traceLabels?: string[];
  misconceptionId?: string;
}

export interface GradeVerdict {
  correct: boolean;
  partial_credit: number;
  first_wrong_position: number | null;
  error_category: string | null;
  misconception_id?: string | null;
}

export interface MisconceptionCard {
  id: string;
  title: string;
  topicId: string;
  simulatorId: string | null;
  symptom: string;
  explanation: string;
  fixRule: string;
  example: string;
}

export interface TopicMasteryRecord {
  topicId: string;
  attempts: number;
  correct: number;
  score: number;
  intervalDays: 2 | 5 | 10;
  nextReviewAt: string;
  lastAttemptAt: string;
}

export interface QuestionProgressState {
  attempts: number;
  solved: boolean;
  highestUnlockedHint: 0 | 1 | 2 | 3 | 4;
  viewedLevel3: boolean;
  lastVerdict: GradeVerdict | null;
}

export interface DueReviewItem {
  topic: string;
  interval_days: number;
  due_at: string;
}

export interface SimulatorSnapshot {
  id: string;
  simulatorId: string;
  simulatorTitle: string;
  topicId?: string;
  capturedAt: string;
  route: string;
  stateSummary: string;
  payload: Record<string, unknown>;
}

export interface DoubtReply {
  id: string;
  threadId: string;
  authorLabel: string;
  authorRole: UserRole | 'anonymous';
  isAnonymous: boolean;
  body: string;
  createdAt: string;
  helpfulCount: number;
  reactedByMe?: boolean;
  isVerified: boolean;
  verifiedByRole?: 'faculty' | 'ta';
  isSolution: boolean;
}

export interface DoubtThread {
  id: string;
  title: string;
  description: string;
  unit: number;
  topicId: string;
  authorLabel: string;
  authorRole: UserRole | 'anonymous';
  isAnonymous: boolean;
  createdAt: string;
  updatedAt: string;
  solved: boolean;
  helpfulCount: number;
  reactedByMe?: boolean;
  offTrackFlags: number;
  collapsedAsOffTrack: boolean;
  imageDataUrl?: string;
  imageName?: string;
  snapshot?: SimulatorSnapshot | null;
  replies: DoubtReply[];
}

export interface TutorCitation {
  title: string;
  section?: string;
  page?: string;
  sourceType: 'textbook' | 'syllabus' | 'lab-manual' | 'faculty-note';
}

export interface TutorChatMessage {
  id: string;
  role: 'user' | 'assistant' | 'system-error';
  content: string;
  createdAt: string;
  citations?: TutorCitation[];
  feedback?: 'up' | 'down' | null;
  feedbackNote?: string;
  isAIGenerated?: boolean;
}

export interface TutorContext {
  unit?: number;
  topicId?: string;
  topicTitle?: string;
  step?: TopicStep;
  questionId?: string;
  questionStem?: string;
  snapshot?: SimulatorSnapshot | null;
}

export interface PreLabPinQuestion {
  id: string;
  icNumber: string;
  icName: string;
  pinCount: 14 | 16;
  targetPin: number;
  prompt: string;
  choices: string[];
  expectedChoice: string;
  explanation: string;
  pinLabels: Record<number, string>;
}

export interface PreLabVivaQuestion {
  id: string;
  experiment: string;
  icNumber: string;
  kind: 'mcq' | 'short';
  prompt: string;
  choices?: string[];
  expectedAnswer: string;
  explanation: string;
}

export interface DataRecordRow {
  inputs: string;
  expectedOutput: string;
  observedOutput: string;
}

export interface DataRecordEntry {
  id: string;
  experimentNumber: string;
  experimentTitle: string;
  icUsed: string;
  date: string;
  status: 'draft' | 'saved';
  rows: DataRecordRow[];
  observations: string;
  updatedAt: string;
}

export interface LabNotebookEntry {
  id: string;
  experimentNumber: string;
  experimentTitle: string;
  date: string;
  icsUsed: string;
  status: 'in-progress' | 'completed' | 'reviewed';
  aim: string;
  components: string;
  circuitDetails: string;
  truthTableNotes: string;
  observations: string;
  results: string;
  facultyRemarks?: string;
  snapshot?: SimulatorSnapshot | null;
  updatedAt: string;
}

export type NotificationKind =
  | 'announcement'
  | 'doubt-reply'
  | 'faculty-verified'
  | 'question-published'
  | 'lab-update'
  | 'assignment'
  | 'ai-tutor';

export interface AppNotification {
  id: string;
  kind: NotificationKind;
  title: string;
  message: string;
  targetRoute: string;
  createdAt: string;
  read: boolean;
}

export type AssessmentTypeFilter = 'ALL' | 'practice' | 'assignment' | 'prelab';

export interface InsightsFilters {
  unit: number | 'ALL';
  topicId: string;
  section: string;
  dateFrom: string;
  dateTo: string;
  assessmentType: AssessmentTypeFilter;
}

export interface ClassActivityItem {
  id: string;
  summary: string;
  topicId?: string;
  section?: string;
  timestamp: string;
}

export interface MisconceptionCellMetric {
  topicId: string;
  unit: number;
  misconceptionId: string;
  affectedStudents: number;
  totalAttemptedStudents: number;
  percentage: number;
  severity: 'low' | 'medium' | 'high';
  questionIds: string[];
}

export interface COAttainmentRecord {
  co: CourseOutcome;
  unitNumbers: number[];
  contributingTopics: string[];
  questionCount: number;
  studentScores: number[];
  averageScore: number;
}

export interface StudentPerformanceDetail {
  userId: string;
  name: string;
  email: string;
  section: string;
  questionsAttempted: number;
  correctAttempts: number;
  incorrectAttempts: number;
  hintUsageCount: number;
  repeatedMisconceptionIds: string[];
  topicMastery: Record<string, number>;
  lastPracticeAt: string | null;
  labNotebookCompleted: number;
  preLabCompleted: number;
}

export interface WeakestTopicMetric {
  topic: string;
  accuracy: number;
  attempts: number;
}

export interface HintUsageMetric {
  topic: string;
  avg_hints: number;
  attempts: number;
}

export interface FacultyInsightsData {
  source: 'api' | 'empty' | 'demo-preview';
  enrolledStudents: number;
  activeStudents: number;
  totalQuestionsAttempted: number;
  overallMasteryPercent: number | null;
  averageAssessmentScore: number | null;
  recentActivity: ClassActivityItem[];
  heatmapCells: MisconceptionCellMetric[];
  coRecords: COAttainmentRecord[];
  students: StudentPerformanceDetail[];
  weakestTopics?: WeakestTopicMetric[];
  hintUsageByTopic?: HintUsageMetric[];
  doubtVolumeByTopic?: Record<string, number>;
}

export type ELPhaseStatus =
  | 'Not Started'
  | 'In Progress'
  | 'Submitted'
  | 'Under Review'
  | 'Revision Required'
  | 'Approved';

export interface ELReviewPhase {
  phaseNumber: 1 | 2 | 3;
  title: string;
  objectives: string;
  deadline: string;
  submissionSummary: string;
  attachmentUrlOrName: string;
  facultyFeedback: string;
  status: ELPhaseStatus;
  marks: number | null;
  maxMarks: number;
  updatedAt: string;
}

export interface ELStudentMember {
  userId: string;
  name: string;
  email: string;
  department: string;
}

export interface ELProjectBatch {
  id: string;
  batchCode: string;
  title: string;
  description: string;
  mentorEmail: string;
  mentorName: string;
  startDate: string;
  deadline: string;
  students: [ELStudentMember, ELStudentMember, ELStudentMember];
  phases: [ELReviewPhase, ELReviewPhase, ELReviewPhase];
  createdAt: string;
}

export type AssignmentStatus = 'draft' | 'published' | 'closed' | 'archived';

export interface AssignmentItem {
  id: string;
  title: string;
  description: string;
  unit: number;
  topicId: string;
  co: CourseOutcome;
  difficulty: 1 | 2 | 3;
  questionIds: string[];
  resourceNotes: string;
  maxMarks: number;
  startDate: string;
  deadline: string;
  status: AssignmentStatus;
  createdAt: string;
  updatedAt: string;
}

export interface AssignmentSubmission {
  id: string;
  assignmentId: string;
  studentEmail: string;
  studentName: string;
  answerText: string;
  attachmentName: string;
  submittedAt: string;
  status: 'submitted' | 'graded';
  marks: number | null;
  feedback: string;
}

export type AnnouncementPriority = 'normal' | 'important' | 'urgent';

export interface AnnouncementItem {
  id: string;
  title: string;
  message: string;
  targetAudience: string;
  priority: AnnouncementPriority;
  publishAt: string;
  status: 'scheduled' | 'published' | 'archived';
  createdBy: string;
  createdAt: string;
  readByMe?: boolean;
}

export type AITutorReviewStatus =
  | 'Pending'
  | 'Approved'
  | 'Needs Improvement'
  | 'Incorrect';

export interface AITutorReviewItem {
  responseId: string;
  topicId: string;
  contextSummary: string;
  studentPrompt: string;
  aiResponse: string;
  citations: TutorCitation[];
  reviewerEmail: string | null;
  accuracyRating: number | null;
  relevanceRating: number | null;
  citationCorrect: boolean | null;
  safetyRating: number | null;
  comments: string;
  failureCategory: string;
  status: AITutorReviewStatus;
  createdAt: string;
}

export interface PilotMetricsData {
  source: 'api' | 'empty';
  targetRange: string;
  onboardedStudents: number;
  activeUsers: number;
  questionsAttempted: number;
  practiceCompletionPercent: number | null;
  doubtsPosted: number;
  doubtsResolved: number;
  aiTutorQueries: number;
  preLabCompleted: number;
  labNotebookEntries: number;
}

export interface PilotFeedbackNote {
  id: string;
  participantRole: 'student' | 'faculty' | 'ta';
  summary: string;
  category: 'onboarding' | 'simulators' | 'practice' | 'doubts' | 'ai-tutor' | 'lab';
  createdAt: string;
}
