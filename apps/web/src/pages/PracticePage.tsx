import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  fetchMasteryAndReviews,
  fetchPublishedQuestions,
  fetchUserAttempts,
  startExamSession,
  submitAttempt,
  submitExamSession,
  unlockHint,
  type BackendAttemptSummary,
  type ExamSubmitResult,
} from '../api/practice';
import { AITutorPanel } from '../components/ai-tutor/AITutorPanel';
import { HintLadder } from '../components/practice/HintLadder';
import { MasteryMap } from '../components/practice/MasteryMap';
import { MisconceptionModal } from '../components/practice/MisconceptionModal';
import {
  inferTraceStepCount,
  parseMcqFromStem,
  QuestionRenderer,
} from '../components/practice/QuestionRenderer';
import { allTopics, findMisconception, findTopic, misconceptions, units } from '../content';
import { getActiveSnapshot } from '../services/snapshot';
import type {
  DueReviewItem,
  GradeVerdict,
  MisconceptionCard,
  PracticeQuestion,
} from '../types/domain';

interface PracticeWorkspaceProps {
  initialTopicId?: string;
  compactHeader?: boolean;
}

interface QuestionAttemptState {
  attempts: number;
  solved: boolean;
  lastVerdict: GradeVerdict | null;
}

interface ActiveExamState {
  examId: string;
  expiresAtMs: number;
  questions: PracticeQuestion[];
}

function defaultAnswerFor(question: PracticeQuestion): string | string[] {
  if (question.uiFormat === 'truth_table' && question.truthTable) {
    return question.truthTable.rows.map(() => '0');
  }
  if (question.kind === 'trace') {
    return Array.from({ length: inferTraceStepCount(question) }, () => '');
  }
  return '';
}

function summarizeAttempts(
  rows: BackendAttemptSummary[],
): {
  byQuestion: Record<string, QuestionAttemptState>;
  maxHintsByQuestion: Record<string, number>;
} {
  const byQuestion: Record<string, QuestionAttemptState> = {};
  const maxHintsByQuestion: Record<string, number> = {};

  for (const row of rows) {
    const prev = byQuestion[row.question_id] ?? {
      attempts: 0,
      solved: false,
      lastVerdict: null,
    };
    byQuestion[row.question_id] = {
      attempts: prev.attempts + 1,
      solved: prev.solved || row.correct,
      lastVerdict: {
        correct: row.correct,
        partial_credit: row.partial_credit,
        first_wrong_position: row.first_wrong_position,
        error_category: row.error_category,
      },
    };
    maxHintsByQuestion[row.question_id] = Math.max(
      maxHintsByQuestion[row.question_id] ?? 0,
      row.hints_used ?? 0,
    );
  }

  return { byQuestion, maxHintsByQuestion };
}

export function PracticeWorkspace({
  initialTopicId = 'ALL',
  compactHeader = false,
}: PracticeWorkspaceProps) {
  const [questions, setQuestions] = useState<PracticeQuestion[]>([]);
  const [loading, setLoading] = useState(true);
  const [apiStatus, setApiStatus] = useState<{
    connected: boolean;
    authenticated: boolean;
    error: string | null;
  }>({
    connected: false,
    authenticated: false,
    error: null,
  });

  const [selectedUnit, setSelectedUnit] = useState<'ALL' | number>(() =>
    initialTopicId === 'ALL' ? 'ALL' : findTopic(initialTopicId)?.unit.unit ?? 'ALL',
  );
  const [selectedTopicId, setSelectedTopicId] = useState(initialTopicId);
  const [activeIndex, setActiveIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string | string[]>>({});
  const [attemptStateByQuestion, setAttemptStateByQuestion] = useState<
    Record<string, QuestionAttemptState>
  >({});
  const [unlockedHintsByQuestion, setUnlockedHintsByQuestion] = useState<
    Record<string, Partial<Record<1 | 2 | 3 | 4, string>>>
  >({});
  const [viewedLevel3ByQuestion, setViewedLevel3ByQuestion] = useState<
    Record<string, boolean>
  >({});
  const [loadingHintLevel, setLoadingHintLevel] = useState<number | null>(null);
  const [hintError, setHintError] = useState<string | null>(null);

  const [masteryScores, setMasteryScores] = useState<Record<string, number>>({});
  const [dueReviews, setDueReviews] = useState<DueReviewItem[]>([]);

  const [examSession, setExamSession] = useState<ActiveExamState | null>(null);
  const [examResult, setExamResult] = useState<ExamSubmitResult | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [examBusy, setExamBusy] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [escalateBanner, setEscalateBanner] = useState(false);
  const [questionStartMs, setQuestionStartMs] = useState(() => Date.now());
  const [activeMisconception, setActiveMisconception] =
    useState<MisconceptionCard | null>(null);

  useEffect(() => {
    setSelectedTopicId(initialTopicId);
    setActiveIndex(0);
  }, [initialTopicId]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    fetchPublishedQuestions().then(async (result) => {
      if (cancelled) return;
      setQuestions(result.questions);
      setApiStatus({
        connected: result.apiConnected,
        authenticated: result.authenticated,
        error: result.error,
      });

      if (result.authenticated) {
        const [attemptRows, masteryData] = await Promise.all([
          fetchUserAttempts(),
          fetchMasteryAndReviews(),
        ]);
        if (cancelled) return;
        const { byQuestion, maxHintsByQuestion } = summarizeAttempts(attemptRows);
        setAttemptStateByQuestion(byQuestion);

        const viewedMap: Record<string, boolean> = {};
        for (const [qid, maxHints] of Object.entries(maxHintsByQuestion)) {
          if (maxHints >= 3) viewedMap[qid] = true;
        }
        setViewedLevel3ByQuestion(viewedMap);
        setMasteryScores(masteryData.mastery);
        setDueReviews(masteryData.due);
      }
      setLoading(false);
    });

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!examSession) return;
    const updateClock = () => {
      const remaining = Math.max(
        0,
        Math.ceil((examSession.expiresAtMs - Date.now()) / 1000),
      );
      setSecondsLeft(remaining);
    };
    updateClock();
    const timer = setInterval(updateClock, 1000);
    return () => clearInterval(timer);
  }, [examSession]);

  const unitTopics =
    selectedUnit === 'ALL'
      ? allTopics
      : units.find((u) => u.unit === selectedUnit)?.topics ?? allTopics;
  const unitTopicIds = new Set(unitTopics.map((t) => t.id));

  const examMode = examSession !== null;
  const displayQuestions = examSession
    ? examSession.questions
    : selectedTopicId !== 'ALL'
      ? questions.filter((q) => q.topic === selectedTopicId)
      : selectedUnit === 'ALL'
        ? questions
        : questions.filter((q) => unitTopicIds.has(q.topic));

  const safeIndex =
    displayQuestions.length > 0
      ? Math.min(activeIndex, displayQuestions.length - 1)
      : 0;
  const activeQuestion = displayQuestions[safeIndex] ?? null;

  useEffect(() => {
    setQuestionStartMs(Date.now());
    setHintError(null);
    setActionError(null);
    setEscalateBanner(false);
  }, [activeQuestion?.id, examMode]);

  const activeProgress: QuestionAttemptState = activeQuestion
    ? attemptStateByQuestion[activeQuestion.id] ?? {
        attempts: 0,
        solved: false,
        lastVerdict: null,
      }
    : { attempts: 0, solved: false, lastVerdict: null };

  const unlockedHints = activeQuestion
    ? unlockedHintsByQuestion[activeQuestion.id] ?? {}
    : {};
  const viewedLevel3 = activeQuestion
    ? Boolean(viewedLevel3ByQuestion[activeQuestion.id] || unlockedHints[3])
    : false;

  async function handleStartExam() {
    setActionError(null);
    setExamResult(null);
    if (!apiStatus.authenticated) {
      setActionError('Sign in with your RVCE Google account to start a timed Exam Mode session.');
      return;
    }
    setExamBusy(true);
    const res = await startExamSession(15, 10);
    setExamBusy(false);
    if (!res.ok || !res.exam_id || !res.questions) {
      setActionError(res.error ?? 'Could not start Exam Mode session.');
      return;
    }
    const expiresAtMs = res.expires_at
      ? new Date(res.expires_at).getTime()
      : Date.now() + 15 * 60 * 1000;
    setExamSession({
      examId: res.exam_id,
      expiresAtMs,
      questions: res.questions,
    });
    setActiveIndex(0);
  }

  async function handleFinishExam() {
    if (!examSession) return;
    setExamBusy(true);
    setActionError(null);
    const examAnswers: Record<string, string | string[]> = {};
    for (const q of examSession.questions) {
      examAnswers[q.id] = answers[q.id] ?? defaultAnswerFor(q);
    }
    const result = await submitExamSession(examSession.examId, examAnswers);
    setExamBusy(false);
    if (!result.ok) {
      setActionError(result.error ?? 'Failed to submit exam session.');
      return;
    }
    setExamResult(result);
    setExamSession(null);
    setActiveIndex(0);
    const masteryData = await fetchMasteryAndReviews();
    setMasteryScores(masteryData.mastery);
    setDueReviews(masteryData.due);
  }

  async function handleSubmit() {
    if (!activeQuestion) return;
    if (!apiStatus.authenticated) {
      setActionError('Sign in with your RVCE Google account so answers are graded server-side.');
      return;
    }
    const answer = answers[activeQuestion.id] ?? defaultAnswerFor(activeQuestion);
    const timeTakenSeconds = Math.max(1, Math.round((Date.now() - questionStartMs) / 1000));

    setSubmitting(true);
    setActionError(null);
    const res = await submitAttempt({
      questionId: activeQuestion.id,
      answer,
      timeTakenSeconds,
      snapshot: getActiveSnapshot(),
    });
    setSubmitting(false);

    if (!res.ok || !res.verdict) {
      setActionError(res.error ?? 'Server grading failed.');
      return;
    }

    const verdict = res.verdict;
    setAttemptStateByQuestion((prev) => {
      const current = prev[activeQuestion.id] ?? {
        attempts: 0,
        solved: false,
        lastVerdict: null,
      };
      return {
        ...prev,
        [activeQuestion.id]: {
          attempts: current.attempts + 1,
          solved: current.solved || verdict.correct,
          lastVerdict: verdict,
        },
      };
    });

    setEscalateBanner(Boolean(verdict.escalate_to_doubt_hub));

    const masteryData = await fetchMasteryAndReviews();
    setMasteryScores(masteryData.mastery);
    setDueReviews(masteryData.due);

    if (!verdict.correct) {
      const card =
        findMisconception(verdict.misconception_id ?? activeQuestion.misconceptionId) ??
        misconceptions.find((item) => item.topicId === activeQuestion.topic) ??
        null;
      if (card) {
        setActiveMisconception(card);
      }
    }
  }

  async function handleRequestHint(level: 1 | 2 | 3 | 4) {
    if (!activeQuestion) return;
    if (!apiStatus.authenticated) {
      setHintError('Sign in with your RVCE Google account to unlock server-tracked hints.');
      return;
    }
    setHintError(null);
    setLoadingHintLevel(level);
    const res = await unlockHint(activeQuestion.id, level);
    setLoadingHintLevel(null);

    if (!res.ok || !res.hint) {
      setHintError(res.error ?? `Could not unlock Level ${level} hint.`);
      return;
    }

    setUnlockedHintsByQuestion((prev) => ({
      ...prev,
      [activeQuestion.id]: {
        ...(prev[activeQuestion.id] ?? {}),
        [level]: res.hint,
      },
    }));

    if (level >= 3) {
      setViewedLevel3ByQuestion((prev) => ({ ...prev, [activeQuestion.id]: true }));
    }
    if (res.escalate_to_doubt_hub) {
      setEscalateBanner(true);
    }
  }

  const mm = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const ss = String(secondsLeft % 60).padStart(2, '0');

  const stemPrompt = activeQuestion
    ? activeQuestion.kind === 'choice' && (!activeQuestion.choices || activeQuestion.choices.length === 0)
      ? parseMcqFromStem(activeQuestion.stem).prompt
      : activeQuestion.stem
    : '';

  const sortedMisconceptions = activeQuestion
    ? [
        ...misconceptions.filter((m) => m.id === activeQuestion.misconceptionId),
        ...misconceptions.filter(
          (m) => m.topicId === activeQuestion.topic && m.id !== activeQuestion.misconceptionId,
        ),
        ...misconceptions.filter(
          (m) => m.topicId !== activeQuestion.topic && m.id !== activeQuestion.misconceptionId,
        ),
      ]
    : misconceptions;

  return (
    <>
      {!compactHeader && (
        <>
          <p className="eyebrow">PRACTICE WORKSPACE · PHASE 2</p>
          <h1>Practice &amp; Mastery</h1>
          <p>
            Server-graded problems across binary, hex, numeric, MCQ, and sequence trace
            formats with a persistent 4-level hint ladder and spaced-repetition tracking.
          </p>
        </>
      )}

      <section className="card">
        <div className="controls" style={{ justifyContent: 'space-between', rowGap: 12 }}>
          <div className="topic-meta">
            <span className="badge">
              {displayQuestions.length} question{displayQuestions.length === 1 ? '' : 's'}
            </span>
            <span className={`badge ${apiStatus.connected ? 'success' : 'warn'}`}>
              {apiStatus.connected
                ? `Backend live (${questions.length} published)`
                : 'Backend API unreachable'}
            </span>
            <span className={`badge ${apiStatus.authenticated ? 'success' : 'neutral'}`}>
              {apiStatus.authenticated ? 'Signed-in grading active' : 'Guest read-only'}
            </span>
            {!examMode && selectedTopicId !== 'ALL' && (
              <span className="badge neutral">Topic: {selectedTopicId}</span>
            )}
            {examMode && <span className="badge warn mono">EXAM TIMER {mm}:{ss}</span>}
          </div>

          <div className="controls">
            {!compactHeader && !examMode && (
              <>
                <label className="field" style={{ minWidth: 165 }}>
                  <span className="sr-only">Filter by unit</span>
                  <select
                    aria-label="Filter by unit"
                    value={selectedUnit}
                    onChange={(e) => {
                      const nextUnit =
                        e.target.value === 'ALL' ? 'ALL' : Number(e.target.value);
                      setSelectedUnit(nextUnit);
                      if (
                        nextUnit !== 'ALL' &&
                        selectedTopicId !== 'ALL' &&
                        findTopic(selectedTopicId)?.unit.unit !== nextUnit
                      ) {
                        setSelectedTopicId('ALL');
                      }
                      setActiveIndex(0);
                    }}
                  >
                    <option value="ALL">All units ({questions.length})</option>
                    {units.map((u) => {
                      const uCount = questions.filter((q) =>
                        u.topics.some((t) => t.id === q.topic),
                      ).length;
                      return (
                        <option key={u.unit} value={u.unit}>
                          Unit {u.unit} — {u.co} ({uCount})
                        </option>
                      );
                    })}
                  </select>
                </label>

                <label className="field" style={{ minWidth: 210 }}>
                  <span className="sr-only">Filter by syllabus topic</span>
                  <select
                    aria-label="Filter by syllabus topic"
                    value={selectedTopicId}
                    onChange={(e) => {
                      const nextTopic = e.target.value;
                      setSelectedTopicId(nextTopic);
                      if (nextTopic !== 'ALL') {
                        const matchedUnit = findTopic(nextTopic)?.unit.unit;
                        if (matchedUnit) setSelectedUnit(matchedUnit);
                      }
                      setActiveIndex(0);
                    }}
                  >
                    <option value="ALL">
                      {selectedUnit === 'ALL'
                        ? `All topics (${questions.length})`
                        : `All Unit ${selectedUnit} topics (${questions.filter((q) => unitTopicIds.has(q.topic)).length})`}
                    </option>
                    {units.map((unitGroup) => (
                      <optgroup
                        key={unitGroup.unit}
                        label={`Unit ${unitGroup.unit}: ${unitGroup.title}`}
                      >
                        {unitGroup.topics.map((topic) => {
                          const count = questions.filter((q) => q.topic === topic.id).length;
                          return (
                            <option key={topic.id} value={topic.id}>
                              {topic.id} — {topic.title} ({count})
                            </option>
                          );
                        })}
                      </optgroup>
                    ))}
                  </select>
                </label>
              </>
            )}

            {examMode ? (
              <>
                <button type="button" disabled={examBusy} onClick={handleFinishExam}>
                  {examBusy ? 'Submitting exam...' : 'Submit Exam'}
                </button>
                <button
                  type="button"
                  className="ghost"
                  onClick={() => {
                    setExamSession(null);
                    setActiveIndex(0);
                  }}
                >
                  Cancel Exam
                </button>
              </>
            ) : (
              <button
                type="button"
                className="ghost"
                disabled={examBusy || questions.length === 0}
                onClick={handleStartExam}
              >
                {examBusy ? 'Starting...' : 'Start Exam Mode (15m)'}
              </button>
            )}
          </div>
        </div>

        {!apiStatus.authenticated && apiStatus.connected && (
          <div className="notice warn" style={{ marginTop: 12 }}>
            <p>
              Answer keys and hint text live on the server.{' '}
              <Link to="/login">Sign in with your RVCE Google account</Link> to submit
              answers, unlock hints, and track mastery across sessions.
            </p>
          </div>
        )}

        {apiStatus.error && (
          <div className="notice danger" role="alert" style={{ marginTop: 12 }}>
            <p>{apiStatus.error}</p>
          </div>
        )}

        {actionError && (
          <div className="notice danger" role="alert" style={{ marginTop: 12 }}>
            <p>{actionError}</p>
          </div>
        )}
      </section>

      {examResult && (
        <section className="card" role="status">
          <p className="eyebrow">EXAM MODE SUMMARY</p>
          <h2>
            Score: {examResult.score} / {examResult.total_questions}
          </h2>
          {examResult.mistakes && examResult.mistakes.length > 0 ? (
            <div className="table-list">
              <p>Review these incorrect questions:</p>
              {examResult.mistakes.map((m) => (
                <div key={m.question_id} className="notice danger">
                  <p>
                    <strong className="mono">{m.question_id}</strong> ({m.topic}) ·{' '}
                    {m.error_category ?? 'mismatch'}
                    {m.first_wrong_position !== null
                      ? ` · first wrong position #${m.first_wrong_position + 1}`
                      : ''}
                  </p>
                </div>
              ))}
            </div>
          ) : (
            <div className="notice success">
              <p>Perfect score on every question in this timed exam.</p>
            </div>
          )}
        </section>
      )}

      {loading ? (
        <section className="card">
          <p>Loading published questions from backend...</p>
        </section>
      ) : displayQuestions.length === 0 ? (
        <section className="card">
          <h2>No published questions found for this filter</h2>
          <p>
            Published questions from <code>content/seed/questions.json</code> and any new
            items published in <Link to="/faculty/questions">Faculty Question Editor</Link>{' '}
            appear here from the FastAPI backend.
          </p>
          {(selectedTopicId !== 'ALL' || selectedUnit !== 'ALL') && (
            <button
              type="button"
              className="secondary"
              onClick={() => {
                setSelectedUnit('ALL');
                setSelectedTopicId('ALL');
                setActiveIndex(0);
              }}
            >
              Show all topics
            </button>
          )}
        </section>
      ) : (
        activeQuestion && (
          <div className="split-grid">
            <div className="table-list">
              <section className="card" style={{ margin: 0 }}>
                <div
                  className="controls"
                  style={{ justifyContent: 'space-between', marginBottom: 12 }}
                >
                  <div className="topic-meta">
                    <span className="badge">{activeQuestion.id}</span>
                    <span className="badge neutral">{activeQuestion.topic}</span>
                    <span className="badge neutral">{activeQuestion.co}</span>
                    <span className="badge neutral">
                      Difficulty {activeQuestion.difficulty}/3
                    </span>
                    {!examMode && activeProgress.solved && (
                      <span className="badge success">Solved</span>
                    )}
                  </div>
                  <span className="mono" style={{ fontSize: 13 }}>
                    {safeIndex + 1} / {displayQuestions.length}
                  </span>
                </div>

                <h2 style={{ whiteSpace: 'pre-wrap' }}>{stemPrompt}</h2>

                <div style={{ margin: '18px 0' }}>
                  <QuestionRenderer
                    question={activeQuestion}
                    value={answers[activeQuestion.id] ?? defaultAnswerFor(activeQuestion)}
                    onChange={(next) =>
                      setAnswers((prev) => ({
                        ...prev,
                        [activeQuestion.id]: next,
                      }))
                    }
                    verdict={examMode ? null : activeProgress.lastVerdict}
                    disabled={examMode && secondsLeft === 0}
                  />
                </div>

                <div className="controls">
                  {!examMode && (
                    <button
                      type="button"
                      disabled={submitting || !apiStatus.authenticated}
                      onClick={handleSubmit}
                    >
                      {submitting ? 'Checking...' : 'Check answer'}
                    </button>
                  )}
                  <button
                    type="button"
                    className="secondary"
                    disabled={safeIndex === 0}
                    onClick={() => setActiveIndex(safeIndex - 1)}
                  >
                    Previous
                  </button>
                  <button
                    type="button"
                    className="secondary"
                    disabled={safeIndex >= displayQuestions.length - 1}
                    onClick={() => setActiveIndex(safeIndex + 1)}
                  >
                    Next question
                  </button>
                </div>

                {!examMode && activeProgress.lastVerdict && (
                  <div
                    className={`notice ${
                      activeProgress.lastVerdict.correct ? 'success' : 'danger'
                    }`}
                    role="status"
                    style={{ marginTop: 16 }}
                  >
                    <p>
                      <strong>
                        {activeProgress.lastVerdict.correct ? 'Correct!' : 'Not quite yet.'}
                      </strong>{' '}
                      Score: {Math.round(activeProgress.lastVerdict.partial_credit * 100)}%
                      {activeProgress.lastVerdict.first_wrong_position !== null
                        ? ` · First wrong step: #${
                            activeProgress.lastVerdict.first_wrong_position + 1
                          }`
                        : ''}
                      {activeProgress.lastVerdict.error_category
                        ? ` · (${activeProgress.lastVerdict.error_category})`
                        : ''}
                    </p>
                  </div>
                )}

                {!examMode && escalateBanner && (
                  <div className="notice warn" style={{ marginTop: 12 }}>
                    <p>
                      Still stuck after full hint or multiple tries?{' '}
                      <Link
                        to={`/doubts?topic=${encodeURIComponent(
                          activeQuestion.topic,
                        )}&question=${encodeURIComponent(activeQuestion.id)}`}
                      >
                        Escalate to Doubt Hub →
                      </Link>
                    </p>
                  </div>
                )}
              </section>

              <HintLadder
                unlockedHints={unlockedHints}
                attempts={activeProgress.attempts}
                viewedLevel3={viewedLevel3}
                examMode={examMode}
                loadingLevel={loadingHintLevel}
                hintError={hintError}
                onRequestHint={handleRequestHint}
              />
            </div>

            <div className="table-list">
              {!examMode && (
                <>
                  <section className="card" style={{ margin: 0 }}>
                    <p className="eyebrow">CORE MISCONCEPTION CARDS</p>
                    <h3>Common ADLD Pitfalls</h3>
                    <p style={{ fontSize: 14 }}>
                      Cards matching <span className="mono">{activeQuestion.topic}</span> are
                      listed first. Click any card for the fix rule and worked example.
                    </p>
                    <div className="table-list">
                      {sortedMisconceptions.slice(0, 6).map((card) => (
                        <button
                          key={card.id}
                          type="button"
                          className="chapter-btn"
                          onClick={() => setActiveMisconception(card)}
                        >
                          <span
                            className={`badge ${
                              card.topicId === activeQuestion.topic ? 'warn' : 'neutral'
                            }`}
                          >
                            {card.topicId}
                          </span>
                          <span>{card.title}</span>
                        </button>
                      ))}
                    </div>
                  </section>

                  <AITutorPanel
                    context={{
                      unit: findTopic(activeQuestion.topic)?.unit.unit,
                      topicId: activeQuestion.topic,
                      topicTitle: findTopic(activeQuestion.topic)?.topic.title,
                      step: 'practice',
                      questionId: activeQuestion.id,
                      questionStem: stemPrompt,
                      snapshot: getActiveSnapshot(),
                    }}
                  />
                </>
              )}
            </div>
          </div>
        )
      )}

      {!compactHeader && !examMode && (
        <MasteryMap
          masteryScores={masteryScores}
          dueReviews={dueReviews}
          selectedTopicId={selectedTopicId}
          onSelectTopic={(id) => {
            setSelectedTopicId(id);
            setActiveIndex(0);
          }}
        />
      )}

      <MisconceptionModal
        card={activeMisconception}
        onClose={() => setActiveMisconception(null)}
      />
    </>
  );
}

export function PracticePage() {
  return <PracticeWorkspace />;
}
