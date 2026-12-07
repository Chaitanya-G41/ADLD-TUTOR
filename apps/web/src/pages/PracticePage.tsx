import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  createPreviewPracticeSet,
  fetchPublishedQuestions,
  getMasteryMap,
  getProgressMap,
  saveProgressMap,
  submitAttempt,
  updateTopicMastery,
} from '../api/practice';
import { AITutorPanel } from '../components/ai-tutor/AITutorPanel';
import { HintLadder } from '../components/practice/HintLadder';
import { MasteryMap } from '../components/practice/MasteryMap';
import { MisconceptionModal } from '../components/practice/MisconceptionModal';
import { QuestionRenderer } from '../components/practice/QuestionRenderer';
import { findMisconception, findTopic, misconceptions } from '../content';
import { getActiveSnapshot } from '../services/snapshot';
import type {
  MisconceptionCard,
  PracticeQuestion,
  QuestionProgressState,
  TopicMasteryRecord,
} from '../types/domain';

interface PracticeWorkspaceProps {
  initialTopicId?: string;
  compactHeader?: boolean;
}

const DEFAULT_PROGRESS: QuestionProgressState = {
  attempts: 0,
  solved: false,
  highestUnlockedHint: 0,
  viewedLevel3: false,
  lastVerdict: null,
};

function defaultAnswerFor(question: PracticeQuestion): string | string[] {
  if (question.uiFormat === 'truth_table' && question.truthTable) {
    return question.truthTable.rows.map(() => '0');
  }
  if (question.kind === 'trace') {
    const len = Array.isArray(question.expected)
      ? question.expected.length
      : question.traceLabels?.length ?? 4;
    return Array.from({ length: len }, () => '');
  }
  return '';
}

export function PracticeWorkspace({
  initialTopicId = 'ALL',
  compactHeader = false,
}: PracticeWorkspaceProps) {
  const [questions, setQuestions] = useState<PracticeQuestion[]>([]);
  const [apiStatus, setApiStatus] = useState<{ connected: boolean; apiCount: number }>({
    connected: false,
    apiCount: 0,
  });
  const [previewLoaded, setPreviewLoaded] = useState(false);
  const [selectedTopicId, setSelectedTopicId] = useState(initialTopicId);
  const [activeIndex, setActiveIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string | string[]>>({});
  const [progressMap, setProgressMap] = useState<Record<string, QuestionProgressState>>(
    () => getProgressMap(),
  );
  const [masteryMap, setMasteryMap] = useState<Record<string, TopicMasteryRecord>>(
    () => getMasteryMap(),
  );
  const [examMode, setExamMode] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(15 * 60);
  const [activeMisconception, setActiveMisconception] =
    useState<MisconceptionCard | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    setSelectedTopicId(initialTopicId);
  }, [initialTopicId]);

  useEffect(() => {
    fetchPublishedQuestions().then((result) => {
      setQuestions(result.questions);
      setApiStatus({ connected: result.apiConnected, apiCount: result.apiCount });
    });
  }, []);

  useEffect(() => {
    if (!examMode) return;
    const timer = setInterval(() => {
      setSecondsLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [examMode]);

  const filteredQuestions =
    selectedTopicId === 'ALL'
      ? questions
      : questions.filter((q) => q.topic === selectedTopicId);

  const safeIndex =
    filteredQuestions.length > 0
      ? Math.min(activeIndex, filteredQuestions.length - 1)
      : 0;
  const activeQuestion = filteredQuestions[safeIndex] ?? null;
  const activeProgress = activeQuestion
    ? progressMap[activeQuestion.id] ?? DEFAULT_PROGRESS
    : DEFAULT_PROGRESS;

  function handleLoadPreviewSet() {
    const preview = createPreviewPracticeSet();
    const map = new Map<string, PracticeQuestion>();
    for (const q of [...questions, ...preview]) {
      map.set(q.id, q);
    }
    setQuestions(Array.from(map.values()));
    setPreviewLoaded(true);
    setSelectedTopicId('ALL');
    setActiveIndex(0);
  }

  function toggleExamMode() {
    if (!examMode) {
      setSecondsLeft(15 * 60);
      setExamMode(true);
    } else {
      setExamMode(false);
    }
  }

  async function handleSubmit() {
    if (!activeQuestion) return;
    const answer = answers[activeQuestion.id] ?? defaultAnswerFor(activeQuestion);
    setSubmitting(true);
    const verdict = await submitAttempt(activeQuestion, answer);
    setSubmitting(false);

    const nextProgress: QuestionProgressState = {
      ...activeProgress,
      attempts: activeProgress.attempts + 1,
      solved: activeProgress.solved || verdict.correct,
      lastVerdict: verdict,
    };

    const nextMap = { ...progressMap, [activeQuestion.id]: nextProgress };
    setProgressMap(nextMap);
    saveProgressMap(nextMap);

    const nextMastery = updateTopicMastery(activeQuestion.topic, verdict.correct);
    setMasteryMap(nextMastery);

    if (!verdict.correct) {
      const card = findMisconception(
        verdict.misconception_id ?? activeQuestion.misconceptionId,
      );
      if (card) {
        setActiveMisconception(card);
      }
    }
  }

  function handleRequestHint(level: 1 | 2 | 3 | 4) {
    if (!activeQuestion) return;
    if (level === 4 && !(activeProgress.attempts >= 2 && activeProgress.viewedLevel3)) {
      return;
    }
    const nextProgress: QuestionProgressState = {
      ...activeProgress,
      highestUnlockedHint: Math.max(
        activeProgress.highestUnlockedHint,
        level,
      ) as 0 | 1 | 2 | 3 | 4,
      viewedLevel3: activeProgress.viewedLevel3 || level >= 3,
    };
    const nextMap = { ...progressMap, [activeQuestion.id]: nextProgress };
    setProgressMap(nextMap);
    saveProgressMap(nextMap);
  }

  const mm = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const ss = String(secondsLeft % 60).padStart(2, '0');

  return (
    <>
      {!compactHeader && (
        <>
          <p className="eyebrow">PRACTICE WORKSPACE · PHASE 2</p>
          <h1>Practice &amp; Mastery</h1>
          <p>
            Auto-checked problems across numeric, binary, hex, MCQ, truth-table, K-map, and
            trace prediction formats with a 4-level hint ladder.
          </p>
        </>
      )}

      <section className="card">
        <div className="controls" style={{ justifyContent: 'space-between' }}>
          <div className="topic-meta">
            <span className="badge">
              {filteredQuestions.length} question
              {filteredQuestions.length === 1 ? '' : 's'}
            </span>
            <span className={`badge ${apiStatus.connected ? 'success' : 'neutral'}`}>
              {apiStatus.connected
                ? `Backend /api/questions: ${apiStatus.apiCount}`
                : 'Backend API offline'}
            </span>
            {selectedTopicId !== 'ALL' && (
              <span className="badge neutral">Topic: {selectedTopicId}</span>
            )}
            {examMode && (
              <span className="badge warn mono">EXAM TIMER {mm}:{ss}</span>
            )}
          </div>

          <div className="controls">
            {!previewLoaded && (
              <button
                type="button"
                className="secondary"
                onClick={handleLoadPreviewSet}
              >
                + Load UI preview set (5 renderers)
              </button>
            )}
            <button
              type="button"
              className={examMode ? 'secondary' : 'ghost'}
              onClick={toggleExamMode}
            >
              {examMode ? 'Exit Exam Mode' : 'Start Exam Mode (15m)'}
            </button>
          </div>
        </div>
      </section>

      {filteredQuestions.length === 0 ? (
        <section className="card">
          <h2>No published questions for this filter yet</h2>
          <p>
            Approved questions from <code>content/seed/questions.json</code> and questions
            you publish in the{' '}
            <Link to="/faculty/questions">Faculty Question Editor</Link> appear here
            automatically. You can also click{' '}
            <strong>+ Load UI preview set (5 renderers)</strong> above to test every
            question type, hint ladder, and misconception popup.
          </p>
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
                    {activeProgress.solved && (
                      <span className="badge success">Solved</span>
                    )}
                  </div>
                  <span className="mono" style={{ fontSize: 13 }}>
                    {safeIndex + 1} / {filteredQuestions.length}
                  </span>
                </div>

                <h2>{activeQuestion.stem}</h2>

                <div style={{ margin: '18px 0' }}>
                  <QuestionRenderer
                    question={activeQuestion}
                    value={
                      answers[activeQuestion.id] ?? defaultAnswerFor(activeQuestion)
                    }
                    onChange={(next) =>
                      setAnswers((prev) => ({
                        ...prev,
                        [activeQuestion.id]: next,
                      }))
                    }
                    verdict={activeProgress.lastVerdict}
                    disabled={examMode && secondsLeft === 0}
                  />
                </div>

                <div className="controls">
                  <button
                    type="button"
                    disabled={submitting || (examMode && secondsLeft === 0)}
                    onClick={handleSubmit}
                  >
                    {submitting ? 'Checking...' : 'Check answer'}
                  </button>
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
                    disabled={safeIndex >= filteredQuestions.length - 1}
                    onClick={() => setActiveIndex(safeIndex + 1)}
                  >
                    Next question
                  </button>
                </div>

                {activeProgress.lastVerdict && (
                  <div
                    className={`notice ${
                      activeProgress.lastVerdict.correct ? 'success' : 'danger'
                    }`}
                    role="status"
                    style={{ marginTop: 16 }}
                  >
                    <p>
                      <strong>
                        {activeProgress.lastVerdict.correct
                          ? 'Correct!'
                          : 'Not quite yet.'}
                      </strong>{' '}
                      Score:{' '}
                      {Math.round(activeProgress.lastVerdict.partial_credit * 100)}%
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
              </section>

              <HintLadder
                hints={activeQuestion.hints}
                attempts={activeProgress.attempts}
                highestUnlocked={activeProgress.highestUnlockedHint}
                viewedLevel3={activeProgress.viewedLevel3}
                examMode={examMode}
                onRequestHint={handleRequestHint}
              />
            </div>

            <div className="table-list">
              <section className="card" style={{ margin: 0 }}>
                <p className="eyebrow">CORE MISCONCEPTION CARDS</p>
                <h3>Common ADLD Pitfalls</h3>
                <p style={{ fontSize: 14 }}>
                  Click any card to inspect the mental-model fix and worked example.
                </p>
                <div className="table-list">
                  {misconceptions.map((card) => (
                    <button
                      key={card.id}
                      type="button"
                      className="chapter-btn"
                      onClick={() => setActiveMisconception(card)}
                    >
                      <span className="badge warn">{card.topicId}</span>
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
                  questionStem: activeQuestion.stem,
                  snapshot: getActiveSnapshot(),
                }}
              />
            </div>
          </div>
        )
      )}

      {!compactHeader && (
        <MasteryMap
          masteryMap={masteryMap}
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
