import { useEffect, useState } from 'react';
import { gradeQuestionLocally } from '../../api/practice';
import {
  LAB_MANUAL_EXPERIMENTS,
  type LabManualExperiment,
} from '../../content/labManual';
import {
  fetchFacultyPrelabReadiness,
  fetchPrelabPassport,
  PRELAB_TRUTH_TABLES,
  submitPrelabPassport,
  type FacultyPrelabReadinessEntry,
} from '../../services/prelab';
import type { AuthSession, GradeVerdict } from '../../types/domain';
import { QuestionRenderer } from '../practice/QuestionRenderer';
import { CircuitsLabExplorer } from './CircuitsLabExplorer';
import { DataRecordingSheet } from './DataRecordingSheet';
import { GatesPrimer } from './GatesPrimer';
import { PinQuiz } from './PinQuiz';
import { VivaPractice } from './VivaPractice';

export function PreLabPassport({
  session = null,
}: {
  session?: AuthSession | null;
}) {
  const [activeSection, setActiveSection] = useState<'gates' | 'experiments'>('gates');
  const [selectedExpKey, setSelectedExpKey] = useState<string>(
    LAB_MANUAL_EXPERIMENTS[0].key,
  );
  const [ttAnswers, setTtAnswers] = useState<Record<string, string[]>>({});
  const [ttVerdicts, setTtVerdicts] = useState<Record<string, GradeVerdict>>({});
  const [passportStatus, setPassportStatus] = useState<string | null>(null);
  const [passportReady, setPassportReady] = useState<boolean>(false);
  const [submittingPassport, setSubmittingPassport] = useState(false);
  const [readinessList, setReadinessList] = useState<FacultyPrelabReadinessEntry[]>([]);

  const selectedExp: LabManualExperiment =
    LAB_MANUAL_EXPERIMENTS.find((e) => e.key === selectedExpKey) ??
    LAB_MANUAL_EXPERIMENTS[0];
  const experimentId = selectedExp.passportId;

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

  function selectExperiment(exp: LabManualExperiment) {
    setActiveSection('experiments');
    setSelectedExpKey(exp.key);
    setPassportStatus(null);
  }

  function openSection(section: 'gates' | 'experiments') {
    setActiveSection(section);
    setPassportStatus(null);
  }

  const activeTruthTable =
    PRELAB_TRUTH_TABLES.find((q) => q.id === selectedExp.truthTableId) ??
    PRELAB_TRUTH_TABLES[0];
  const activeVerdict = ttVerdicts[activeTruthTable.id] ?? null;

  function checkActiveTruthTable() {
    const ans =
      ttAnswers[activeTruthTable.id] ??
      (activeTruthTable.truthTable?.rows.map(() => '0') ?? ['0', '0', '0', '0']);
    const verdict = gradeQuestionLocally(activeTruthTable, ans);
    setTtVerdicts((prev) => ({ ...prev, [activeTruthTable.id]: verdict }));
  }

  async function handleSubmitPassport() {
    setSubmittingPassport(true);
    setPassportStatus(null);
    const pinAnswers: Record<string, string> = {};
    const verdict = ttVerdicts[activeTruthTable.id];
    if (verdict) {
      pinAnswers[activeTruthTable.id] = verdict.correct ? 'verified' : 'attempted';
    } else {
      pinAnswers.passport_check = 'completed';
    }

    const truthTableRows = [
      {
        question_id: activeTruthTable.id,
        answers: ttAnswers[activeTruthTable.id] ?? [],
        correct: ttVerdicts[activeTruthTable.id]?.correct ?? false,
      },
    ];

    const res = await submitPrelabPassport({
      experimentId,
      pinAnswers,
      truthTable: truthTableRows,
    });
    setSubmittingPassport(false);
    if (!res.ok) {
      setPassportStatus(res.error ?? 'Could not submit Lab Preparation Passport.');
      return;
    }
    setPassportReady(Boolean(res.ready));
    setPassportStatus(
      `${selectedExp.code} Lab Preparation Passport submitted (${res.ready ? 'Ready for bench' : 'Draft'}).`,
    );
  }

  return (
    <>
      <p className="eyebrow">LABORATORY PREPARATION · CS234AI (2025 SCHEME)</p>
      <h1>Lab Preparation &amp; Passport</h1>
      <p>
        Review all 10 TTL logic gates and how each gate works first, then jump directly to any
        experiment (Exp 01–07 and Combined Exp 08–10 CPU Design) with IC pinouts, Logisim
        circuits, truth-table verification, viva questions, and structured data sheets.
      </p>

      {/* Section Switcher & Single-Experiment Selector (no page scrolling) */}
      <nav className="card no-print" aria-label="Lab Preparation section navigation">
        <div className="controls" style={{ justifyContent: 'space-between', marginBottom: 10 }}>
          <p className="eyebrow" style={{ margin: 0 }}>
            SELECT SECTION OR EXPERIMENT VIEW
          </p>
          <div className="controls" style={{ gap: 8 }} role="tablist" aria-label="Lab Preparation sections">
            <button
              type="button"
              role="tab"
              aria-selected={activeSection === 'gates'}
              className={activeSection === 'gates' ? '' : 'secondary'}
              onClick={() => openSection('gates')}
            >
              1. Logic Gates Guide
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeSection === 'experiments'}
              className={activeSection === 'experiments' ? '' : 'secondary'}
              onClick={() => openSection('experiments')}
            >
              2. Experiments (Exp 1–10)
            </button>
          </div>
        </div>

        <div className="pill-row" role="tablist" aria-label="Open individual experiment">
          {LAB_MANUAL_EXPERIMENTS.map((exp) => {
            const isSelected = activeSection === 'experiments' && exp.key === selectedExp.key;
            return (
              <button
                key={exp.key}
                type="button"
                role="tab"
                aria-selected={isSelected}
                className={`filter-pill ${isSelected ? 'active' : ''}`}
                onClick={() => selectExperiment(exp)}
              >
                {exp.navLabel}
              </button>
            );
          })}
        </div>
      </nav>

      {/* SECTION 1: GATES ONLY */}
      {activeSection === 'gates' && (
        <>
          <GatesPrimer />
          <section className="card no-print">
            <div className="controls" style={{ justifyContent: 'space-between' }}>
              <div>
                <p className="eyebrow">NEXT SECTION</p>
                <h2 style={{ margin: 0 }}>Ready to work on an experiment?</h2>
              </div>
              <button
                type="button"
                onClick={() => {
                  selectExperiment(LAB_MANUAL_EXPERIMENTS[0]);
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
              >
                Open Exp 1 · 7483 Excess-3 →
              </button>
            </div>
          </section>
        </>
      )}

      {/* SECTION 2: ONLY THE SELECTED EXPERIMENT */}
      {activeSection === 'experiments' && (
        <>
          <section id="section-experiments" className="card">
            <div className="controls" style={{ justifyContent: 'space-between', marginBottom: 10 }}>
              <div>
                <p className="eyebrow">SECTION 2 · CS234AI LAB EXPERIMENT</p>
                <h2 style={{ margin: 0 }}>
                  {selectedExp.code} — {selectedExp.title}
                </h2>
              </div>
              <span className={`badge ${passportReady ? 'success' : 'neutral'}`}>
                {passportReady ? `${selectedExp.code} Ready` : `${selectedExp.code} Pending`}
              </span>
            </div>

        <div className="topic-meta" style={{ marginBottom: 12 }}>
          <span className="badge">{selectedExp.code}</span>
          <span className="badge neutral">ICs / Tool: {selectedExp.icsUsed}</span>
        </div>

        <p style={{ fontSize: 15 }}>
          <strong>Aim:</strong> {selectedExp.aim}
        </p>

        <div className="split-grid" style={{ marginTop: 14 }}>
          <div className="table-list">
            <div className="topic-item" style={{ margin: 0 }}>
              <strong>Components Required</strong>
              <div className="kmap-wrap" style={{ marginTop: 6 }}>
                <table className="truth-table" style={{ maxWidth: '100%', fontSize: 13 }}>
                  <thead>
                    <tr>
                      <th>Component</th>
                      <th>Specification</th>
                      <th>Qty</th>
                    </tr>
                  </thead>
                  <tbody>
                    {selectedExp.components.map((comp) => (
                      <tr key={comp.item}>
                        <td>{comp.item}</td>
                        <td className="mono">{comp.spec}</td>
                        <td>{comp.qty}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="topic-item" style={{ margin: 0 }}>
              <strong>Procedure</strong>
              <ol style={{ margin: '6px 0 0', paddingLeft: 20, fontSize: 14 }}>
                {selectedExp.procedure.map((step, idx) => (
                  <li key={idx} style={{ marginBottom: 4 }}>
                    {step}
                  </li>
                ))}
              </ol>
            </div>
          </div>

          <div className="table-list">
            <div className="topic-item" style={{ margin: 0 }}>
              <strong>Theory &amp; Key Manual Notes</strong>
              {selectedExp.theoryNotes.map((note, idx) => (
                <p key={idx} style={{ margin: '6px 0 0', fontSize: 13.5 }}>
                  {note}
                </p>
              ))}
            </div>

            <div className="topic-item" style={{ margin: 0 }}>
              <strong>{selectedExp.highlightsTitle}</strong>
              <ul style={{ margin: '6px 0 0', paddingLeft: 18, fontSize: 13 }}>
                {selectedExp.highlights.map((hl) => (
                  <li key={hl} className="mono" style={{ marginBottom: 4 }}>
                    {hl}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>

        <CircuitsLabExplorer
          kind={selectedExp.interactiveKind}
          circFiles={selectedExp.circFiles}
        />
      </section>

      {/* Truth-Table Verification for Selected Experiment */}
      <section className="card">
        <p className="eyebrow">TRUTH-TABLE &amp; TRACE VERIFICATION · {selectedExp.code}</p>
        <h2>Verify {selectedExp.code} Expected Outputs</h2>
        <div className="topic-item">
          <div className="topic-meta">
            <span className="badge">{activeTruthTable.id}</span>
            <span className="badge neutral">{activeTruthTable.co}</span>
          </div>
          <strong style={{ margin: '6px 0 10px' }}>{activeTruthTable.stem}</strong>

          <QuestionRenderer
            question={activeTruthTable}
            value={
              ttAnswers[activeTruthTable.id] ??
              (activeTruthTable.truthTable?.rows.map(() => '0') ?? [])
            }
            onChange={(next) =>
              setTtAnswers((prev) => ({
                ...prev,
                [activeTruthTable.id]: Array.isArray(next) ? next : [],
              }))
            }
            verdict={activeVerdict}
          />

          <div className="controls" style={{ marginTop: 12 }}>
            <button type="button" onClick={checkActiveTruthTable}>
              Verify truth table
            </button>
          </div>

          {activeVerdict && (
            <div
              className={`notice ${activeVerdict.correct ? 'success' : 'danger'}`}
              role="status"
            >
              <p>
                <strong>
                  {activeVerdict.correct ? 'Truth table verified!' : 'Check outputs:'}
                </strong>{' '}
                Score {Math.round(activeVerdict.partial_credit * 100)}%
                {activeVerdict.first_wrong_position !== null
                  ? ` · First mismatch at row #${activeVerdict.first_wrong_position + 1}`
                  : ''}
              </p>
            </div>
          )}
        </div>
      </section>

      <PinQuiz preferredPinId={selectedExp.pinQuizIds[0]} />

      <VivaPractice preferredIc={selectedExp.vivaFilter[0]} />

      <DataRecordingSheet selectedExperiment={selectedExp} />

      <section className="card">
        <div className="controls" style={{ justifyContent: 'space-between' }}>
          <div>
            <p className="eyebrow">LAB PREPARATION READINESS SYNC</p>
            <h2 style={{ margin: 0 }}>Submit Lab Preparation Passport</h2>
          </div>
          <span className={`badge ${passportReady ? 'success' : 'neutral'}`}>
            {passportReady ? `${selectedExp.code} Ready` : `${selectedExp.code} Pending`}
          </span>
        </div>

            <div className="controls" style={{ marginTop: 14, justifyContent: 'space-between' }}>
              <span style={{ fontSize: 14, color: 'var(--text-muted)' }}>
                Submitting readiness for <strong>{selectedExp.code}</strong> ({selectedExp.icsUsed})
              </span>
              <button
                type="button"
                disabled={submittingPassport}
                onClick={handleSubmitPassport}
              >
                {submittingPassport ? 'Submitting...' : `Submit ${selectedExp.code} Passport`}
              </button>
            </div>

            {passportStatus && (
              <div className="notice" role="status" style={{ marginTop: 12 }}>
                <p>{passportStatus}</p>
              </div>
            )}

            {isFacultyOrAdmin && (
              <div style={{ marginTop: 16 }}>
                <h3>Faculty Readiness Check ({selectedExp.code})</h3>
                {readinessList.length === 0 ? (
                  <p style={{ margin: 0, fontSize: 13 }}>
                    No student Lab Preparation submissions recorded for {selectedExp.code} yet.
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
      )}
    </>
  );
}
