import { useState } from 'react';
import { gradeQuestionLocally } from '../../api/practice';
import { PRELAB_TRUTH_TABLES } from '../../services/prelab';
import type { GradeVerdict } from '../../types/domain';
import { QuestionRenderer } from '../practice/QuestionRenderer';
import { DataRecordingSheet } from './DataRecordingSheet';
import { PinQuiz } from './PinQuiz';
import { VivaPractice } from './VivaPractice';

export function PreLabPassport() {
  const [ttAnswers, setTtAnswers] = useState<Record<string, string[]>>({});
  const [ttVerdicts, setTtVerdicts] = useState<Record<string, GradeVerdict>>({});

  function checkTruthTable(qIndex: number) {
    const q = PRELAB_TRUTH_TABLES[qIndex];
    const ans =
      ttAnswers[q.id] ?? (q.truthTable?.rows.map(() => '0') ?? ['0', '0', '0', '0']);
    const verdict = gradeQuestionLocally(q, ans);
    setTtVerdicts((prev) => ({ ...prev, [q.id]: verdict }));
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
    </>
  );
}
