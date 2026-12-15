import { useEffect, useState } from 'react';
import { gradeQuestionLocally } from '../../api/practice';
import {
  fetchFacultyPrelabReadiness,
  fetchPrelabPassport,
  PRELAB_TRUTH_TABLES,
  submitPrelabPassport,
  type FacultyPrelabReadinessEntry,
} from '../../services/prelab';
import type { AuthSession, GradeVerdict } from '../../types/domain';
import { QuestionRenderer } from '../practice/QuestionRenderer';
import { DataRecordingSheet } from './DataRecordingSheet';
import { PinQuiz } from './PinQuiz';
import { VivaPractice } from './VivaPractice';

export function PreLabPassport({
  session = null,
}: {
  session?: AuthSession | null;
}) {
  const [ttAnswers, setTtAnswers] = useState<Record<string, string[]>>({});
  const [ttVerdicts, setTtVerdicts] = useState<Record<string, GradeVerdict>>({});
  const [experimentId, setExperimentId] = useState<number>(1);
  const [passportStatus, setPassportStatus] = useState<string | null>(null);
  const [passportReady, setPassportReady] = useState<boolean>(false);
  const [submittingPassport, setSubmittingPassport] = useState(false);
  const [readinessList, setReadinessList] = useState<FacultyPrelabReadinessEntry[]>([]);

  const isFacultyOrAdmin =
    session?.role === 'faculty' || session?.role === 'admin';

  useEffect(() => {
    let cancelled = false;
    fetchPrelabPassport(experimentId).then((res) => {
      if (cancelled) return;
      setPassportReady(Boolean(res.found && res.ready));
    });
    if (isFacultyOrAdmin) {
      fetchFacultyPrelabReadiness(experimentId).then((res) => {
        if (!cancelled && res.ok) {
          setReadinessList(res.students);
        }
      });
    } else {
      setReadinessList([]);
    }
    return () => {
      cancelled = true;
    };
  }, [experimentId, isFacultyOrAdmin]);

  function checkTruthTable(qIndex: number) {
    const q = PRELAB_TRUTH_TABLES[qIndex];
    const ans =
      ttAnswers[q.id] ?? (q.truthTable?.rows.map(() => '0') ?? ['0', '0', '0', '0']);
    const verdict = gradeQuestionLocally(q, ans);
    setTtVerdicts((prev) => ({ ...prev, [q.id]: verdict }));
  }

  async function handleSubmitPassport() {
    setSubmittingPassport(true);
    setPassportStatus(null);
    const pinAnswers: Record<string, string> = {};
    for (const q of PRELAB_TRUTH_TABLES) {
      const verdict = ttVerdicts[q.id];
      if (verdict) {
        pinAnswers[q.id] = verdict.correct ? 'verified' : 'attempted';
      }
    }
    if (Object.keys(pinAnswers).length === 0) {
      pinAnswers.passport_check = 'completed';
    }
    const truthTableRows = PRELAB_TRUTH_TABLES.map((q) => ({
      question_id: q.id,
      answers: ttAnswers[q.id] ?? [],
      correct: ttVerdicts[q.id]?.correct ?? false,
    }));

    const res = await submitPrelabPassport({
      experimentId,
      pinAnswers,
      truthTable: truthTableRows,
    });
    setSubmittingPassport(false);
    if (!res.ok) {
      setPassportStatus(res.error ?? 'Could not submit Pre-Lab Passport.');
      return;
    }
    setPassportReady(Boolean(res.ready));
    setPassportStatus(
      `Experiment ${experimentId} Pre-Lab Passport submitted (${res.ready ? 'Ready for bench' : 'Draft'}).`,
    );
  }

  return (
    <>
      <p className="eyebrow">LABORATORY PREPARATION · PHASE 3</p>
      <h1>Pre-Lab Passport</h1>
      <p>
        Verify IC pinouts, complete active-LOW / TTL truth tables, practice viva
        questions, and record lab measurements before and during your bench session.
      </p>

      <PinQuiz />

      <section className="card">
        <p className="eyebrow">PRE-LAB SECTION B · TRUTH-TABLE PRACTICE</p>
        <h2>Verify Gate &amp; Decoder Truth Tables</h2>
        <div className="table-list">
          {PRELAB_TRUTH_TABLES.map((q, idx) => {
            const verdict = ttVerdicts[q.id] ?? null;
            return (
              <div key={q.id} className="topic-item">
                <div className="topic-meta">
                  <span className="badge">{q.id}</span>
                  <span className="badge neutral">{q.co}</span>
                </div>
                <strong style={{ margin: '6px 0 10px' }}>{q.stem}</strong>

                <QuestionRenderer
                  question={q}
                  value={ttAnswers[q.id] ?? (q.truthTable?.rows.map(() => '0') ?? [])}
                  onChange={(next) =>
                    setTtAnswers((prev) => ({
                      ...prev,
                      [q.id]: Array.isArray(next) ? next : [],
                    }))
                  }
                  verdict={verdict}
                />

                <div className="controls" style={{ marginTop: 12 }}>
                  <button type="button" onClick={() => checkTruthTable(idx)}>
                    Verify truth table
                  </button>
                </div>

                {verdict && (
                  <div
                    className={`notice ${verdict.correct ? 'success' : 'danger'}`}
                    role="status"
                  >
                    <p>
                      <strong>
                        {verdict.correct ? 'Truth table verified!' : 'Check outputs:'}
                      </strong>{' '}
                      Score {Math.round(verdict.partial_credit * 100)}%
                      {verdict.first_wrong_position !== null
                        ? ` · First mismatch at row #${verdict.first_wrong_position + 1}`
                        : ''}
                    </p>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      <VivaPractice />

      <DataRecordingSheet />

      <section className="card">
        <div className="controls" style={{ justifyContent: 'space-between' }}>
          <div>
            <p className="eyebrow">PRE-LAB READINESS SYNC</p>
            <h2 style={{ margin: 0 }}>Submit Pre-Lab Passport</h2>
          </div>
          <span className={`badge ${passportReady ? 'success' : 'neutral'}`}>
            {passportReady ? `Exp ${experimentId} Ready` : `Exp ${experimentId} Pending`}
          </span>
        </div>

        <div className="controls" style={{ marginTop: 14 }}>
          <label className="field">
            Lab Experiment (1–12)
            <select
              value={experimentId}
              onChange={(e) => setExperimentId(Number(e.target.value))}
            >
              {Array.from({ length: 12 }, (_, idx) => idx + 1).map((num) => (
                <option key={num} value={num}>
                  Experiment {num}
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            disabled={submittingPassport}
            onClick={handleSubmitPassport}
          >
            {submittingPassport ? 'Submitting...' : `Submit Exp ${experimentId} Passport`}
          </button>
        </div>

        {passportStatus && (
          <div className="notice" role="status" style={{ marginTop: 12 }}>
            <p>{passportStatus}</p>
          </div>
        )}

        {isFacultyOrAdmin && (
          <div style={{ marginTop: 16 }}>
            <h3>Faculty Readiness Check (Experiment {experimentId})</h3>
            {readinessList.length === 0 ? (
              <p style={{ margin: 0, fontSize: 13 }}>
                No student Pre-Lab submissions recorded for Experiment {experimentId} yet.
              </p>
            ) : (
              <div className="table-list">
                {readinessList.map((entry) => (
                  <div className="topic-item" key={entry.user_id}>
                    <div className="topic-meta">
                      <span className={`badge ${entry.ready ? 'success' : 'warn'}`}>
                        {entry.ready ? 'Ready' : 'Incomplete'}
                      </span>
                      <span className="mono">{entry.user_id}</span>
                      <small>{entry.submitted_at}</small>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </section>
    </>
  );
}
