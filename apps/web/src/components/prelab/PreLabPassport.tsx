import { useState } from 'react';
import { gradeQuestionLocally } from '../../api/practice';
import {
  LAB_MANUAL_EXPERIMENTS,
  type LabManualExperiment,
} from '../../content/labManual';
import { PRELAB_TRUTH_TABLES } from '../../services/prelab';
import type { AuthSession, GradeVerdict } from '../../types/domain';
import { QuestionRenderer } from '../practice/QuestionRenderer';
import { CircuitsLabExplorer } from './CircuitsLabExplorer';
import { ExperimentDiagrams } from './ExperimentDiagrams';
import { FilledTruthTables } from './FilledTruthTables';
import { GatesPrimer } from './GatesPrimer';
import { PinQuiz } from './PinQuiz';

export function PreLabPassport({
  session: _session = null,
}: {
  session?: AuthSession | null;
}) {
  const [activeSection, setActiveSection] = useState<'gates' | 'experiments'>('gates');
  const [selectedExpKey, setSelectedExpKey] = useState<string>(
    LAB_MANUAL_EXPERIMENTS[0].key,
  );
  const [ttAnswers, setTtAnswers] = useState<Record<string, string[]>>({});
  const [ttVerdicts, setTtVerdicts] = useState<Record<string, GradeVerdict>>({});

  const selectedExp: LabManualExperiment =
    LAB_MANUAL_EXPERIMENTS.find((e) => e.key === selectedExpKey) ??
    LAB_MANUAL_EXPERIMENTS[0];

  function selectExperiment(exp: LabManualExperiment) {
    setActiveSection('experiments');
    setSelectedExpKey(exp.key);
  }

  function openSection(section: 'gates' | 'experiments') {
    setActiveSection(section);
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

  return (
    <>
      <p className="eyebrow">LABORATORY PREPARATION · CS234AI (2025 SCHEME)</p>
      <h1>Lab Preparation &amp; Passport</h1>
      <p>
        Switch between Section 1 (all 10 TTL logic gates, how each gate works, and live truth
        tables) and Section 2 (CS234AI Experiments 01–07 plus Combined Exp 08–10 CPU Design with
        circuit diagrams, Logisim files, and filled lab manual truth tables).
      </p>

      {/* Section Switcher & Single-Experiment Selector (no page scrolling) */}
      <nav className="card no-print" aria-label="Lab Preparation section navigation">
        <div className="controls" style={{ justifyContent: 'space-between', marginBottom: 10 }}>
          <p className="eyebrow" style={{ margin: 0 }}>
            SELECT SECTION OR EXPERIMENT VIEW
          </p>
          <div
            className="controls"
            style={{ gap: 8 }}
            role="tablist"
            aria-label="Lab Preparation sections"
          >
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
            const isSelected =
              activeSection === 'experiments' && exp.key === selectedExp.key;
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
                <h2 style={{ margin: 0 }}>Ready to explore the experiments?</h2>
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
              <span className="badge neutral">{selectedExp.icsUsed}</span>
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
          </section>

          <ExperimentDiagrams expKey={selectedExp.key} />

          <CircuitsLabExplorer
            kind={selectedExp.interactiveKind}
            circFiles={selectedExp.circFiles}
          />

          <FilledTruthTables expKey={selectedExp.key} />

          <section className="card">
            <p className="eyebrow">INTERACTIVE SELF-CHECK · {selectedExp.code}</p>
            <h2>Practice {selectedExp.code} Truth Table</h2>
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
        </>
      )}
    </>
  );
}
