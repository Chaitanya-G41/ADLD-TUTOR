import { useEffect, useState, type FormEvent } from 'react';
import { isValidRvceEmail } from '../../api/auth';
import { FacultyRoleGate } from '../../components/faculty/FacultyRoleGate';
import {
  createDefaultPhases,
  deleteProjectBatch,
  fetchProjectBatches,
  saveProjectBatch,
} from '../../services/projects';
import type {
  AuthSession,
  ELPhaseStatus,
  ELProjectBatch,
  ELReviewPhase,
  ELStudentMember,
} from '../../types/domain';

const PHASE_STATUSES: ELPhaseStatus[] = [
  'Not Started',
  'In Progress',
  'Submitted',
  'Under Review',
  'Revision Required',
  'Approved',
];

function makeBlankStudent(dept = 'CSE'): ELStudentMember {
  return { userId: '', name: '', email: '', department: dept };
}

function isBatchOverdue(batch: ELProjectBatch): boolean {
  const now = Date.now();
  return batch.phases.some(
    (p) =>
      p.status !== 'Approved' &&
      p.deadline &&
      new Date(p.deadline).getTime() < now,
  );
}

function isBatchApproved(batch: ELProjectBatch): boolean {
  return batch.phases.every((p) => p.status === 'Approved');
}

function isBatchAwaitingReview(batch: ELProjectBatch): boolean {
  return batch.phases.some(
    (p) => p.status === 'Submitted' || p.status === 'Under Review',
  );
}

export function ELProjectsPage({ session }: { session: AuthSession | null }) {
  const [batches, setBatches] = useState<ELProjectBatch[]>([]);
  const [fromBackend, setFromBackend] = useState(false);
  const [loading, setLoading] = useState(true);
  const [selectedBatchId, setSelectedBatchId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'in-progress' | 'awaiting' | 'approved' | 'overdue'>('ALL');
  const [showCreator, setShowCreator] = useState(false);

  // Batch creator state (enforces exactly 3 students)
  const [batchCode, setBatchCode] = useState('EL-2026-01');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [mentorName, setMentorName] = useState(session?.name ?? '');
  const [mentorEmail, setMentorEmail] = useState(session?.email ?? '');
  const [startDate, setStartDate] = useState(new Date().toISOString().slice(0, 10));
  const [deadline, setDeadline] = useState('');
  const [students, setStudents] = useState<[ELStudentMember, ELStudentMember, ELStudentMember]>([
    makeBlankStudent('CSE'),
    makeBlankStudent('CD'),
    makeBlankStudent('AIML'),
  ]);
  const [formError, setFormError] = useState<string | null>(null);
  const [reviewNotice, setReviewNotice] = useState<string | null>(null);

  useEffect(() => {
    fetchProjectBatches().then((res) => {
      setBatches(res.batches);
      setFromBackend(res.fromBackend);
      if (res.batches.length > 0) setSelectedBatchId(res.batches[0].id);
      setLoading(false);
    });
  }, []);

  const selectedBatch =
    batches.find((b) => b.id === selectedBatchId) ?? null;

  const filteredBatches = batches
    .filter((b) => {
      if (statusFilter === 'approved') return isBatchApproved(b);
      if (statusFilter === 'awaiting') return isBatchAwaitingReview(b);
      if (statusFilter === 'overdue') return isBatchOverdue(b);
      if (statusFilter === 'in-progress') {
        return !isBatchApproved(b);
      }
      return true;
    })
    .filter((b) => {
      if (!searchQuery.trim()) return true;
      const q = searchQuery.trim().toLowerCase();
      return (
        b.batchCode.toLowerCase().includes(q) ||
        b.title.toLowerCase().includes(q) ||
        b.mentorName.toLowerCase().includes(q) ||
        b.students.some(
          (s) =>
            s.name.toLowerCase().includes(q) ||
            s.email.toLowerCase().includes(q),
        )
      );
    });

  function updateStudent(idx: 0 | 1 | 2, patch: Partial<ELStudentMember>) {
    setStudents((prev) => {
      const next = [...prev] as [ELStudentMember, ELStudentMember, ELStudentMember];
      next[idx] = { ...next[idx], ...patch };
      return next;
    });
  }

  async function handleCreateBatch(e: FormEvent) {
    e.preventDefault();
    setFormError(null);
    if (!batchCode.trim() || !title.trim()) {
      setFormError('Batch code and project title are required.');
      return;
    }
    if (!deadline) {
      setFormError('Set an overall project deadline.');
      return;
    }

    for (let i = 0; i < 3; i++) {
      const s = students[i];
      if (!s.name.trim() || !isValidRvceEmail(s.email)) {
        setFormError(
          `Student ${i + 1} must have a name and valid @rvce.edu.in email (exactly 3 students per batch).`,
        );
        return;
      }
    }

    const normalizedEmails = students.map((s) => s.email.trim().toLowerCase());
    if (new Set(normalizedEmails).size !== 3) {
      setFormError('Duplicate student detected: all 3 members in a batch must be unique.');
      return;
    }

    const normalizedStudents = students.map((s) => ({
      ...s,
      email: s.email.trim().toLowerCase(),
      userId: s.email.trim().toLowerCase(),
      name: s.name.trim(),
    })) as [ELStudentMember, ELStudentMember, ELStudentMember];

    const created: ELProjectBatch = {
      id: `batch-${Date.now()}`,
      batchCode: batchCode.trim(),
      title: title.trim(),
      description: description.trim(),
      mentorEmail: mentorEmail.trim().toLowerCase(),
      mentorName: mentorName.trim() || 'Faculty Mentor',
      startDate,
      deadline,
      students: normalizedStudents,
      phases: createDefaultPhases(deadline),
      createdAt: new Date().toISOString(),
    };

    const res = await saveProjectBatch(created, batches);
    if (!res.ok) {
      setFormError(res.error ?? 'Failed to create EL project batch on backend.');
      return;
    }
    setBatches(res.batches);
    setSelectedBatchId(created.id);
    setShowCreator(false);
    setTitle('');
    setDescription('');
    setStudents([makeBlankStudent('CSE'), makeBlankStudent('CD'), makeBlankStudent('AIML')]);
  }

  async function updatePhase(
    batch: ELProjectBatch,
    phaseIdx: 0 | 1 | 2,
    patch: Partial<ELReviewPhase>,
    noticeText?: string,
  ) {
    setReviewNotice(null);
    const targetPhase = batch.phases[phaseIdx];
    const nextPhase: ELReviewPhase = {
      ...targetPhase,
      ...patch,
      updatedAt: new Date().toISOString(),
    };
    if (nextPhase.status === 'Revision Required' && !nextPhase.facultyFeedback.trim()) {
      setReviewNotice('Enter faculty feedback before requesting a revision.');
      return;
    }

    const nextPhases = [...batch.phases] as [ELReviewPhase, ELReviewPhase, ELReviewPhase];
    nextPhases[phaseIdx] = nextPhase;
    const nextBatch: ELProjectBatch = { ...batch, phases: nextPhases };
    const res = await saveProjectBatch(nextBatch, batches);
    if (!res.ok) {
      setReviewNotice(res.error ?? 'Failed to update EL project phase on backend.');
      return;
    }
    setBatches(res.batches);
    if (noticeText) setReviewNotice(noticeText);
  }

  async function handleDeleteBatch(batch: ELProjectBatch) {
    if (!window.confirm(`Delete EL project batch "${batch.batchCode}: ${batch.title}"?`)) {
      return;
    }
    const res = await deleteProjectBatch(batch.id, batches);
    if (!res.ok) {
      setReviewNotice(res.error ?? 'Failed to delete EL project batch on backend.');
      return;
    }
    setBatches(res.batches);
    setSelectedBatchId(res.batches[0]?.id ?? null);
  }

  const totalBatches = batches.length;
  const approvedCount = batches.filter(isBatchApproved).length;
  const awaitingCount = batches.filter(isBatchAwaitingReview).length;
  const overdueCount = batches.filter(isBatchOverdue).length;
  const inProgressCount = totalBatches - approvedCount;

  const phaseApprovedCounts = [0, 1, 2].map(
    (idx) => batches.filter((b) => b.phases[idx].status === 'Approved').length,
  );

  return (
    <FacultyRoleGate session={session}>
      <div className="controls" style={{ justifyContent: 'space-between' }}>
        <div>
          <div className="topic-meta">
            <span className="role-chip">Faculty Portal</span>
            <span className={`badge ${fromBackend ? 'success' : 'warn'}`}>
              {fromBackend
                ? 'Backend /api/faculty/projects'
                : 'Backend /api/faculty/projects unavailable'}
            </span>
          </div>
          <h1 style={{ marginTop: 10 }}>EL Project Tracker</h1>
          <p>
            Manage 3-student Experiential Learning batches across 3 structured review phases.
          </p>
        </div>

        <button type="button" onClick={() => setShowCreator((p) => !p)}>
          {showCreator ? 'Close Batch Form' : '+ Create 3-Student Batch'}
        </button>
      </div>

      <section className="card">
        <p className="eyebrow">PROJECT PROGRESS OVERVIEW</p>
        <div className="kpi-grid">
          <div className="kpi-box">
            <small>Total Batches</small>
            <strong>{totalBatches}</strong>
          </div>
          <div className="kpi-box">
            <small>In Progress</small>
            <strong>{inProgressCount}</strong>
          </div>
          <div className="kpi-box">
            <small>Awaiting Review</small>
            <strong>{awaitingCount}</strong>
          </div>
          <div className="kpi-box">
            <small>Fully Approved</small>
            <strong>{approvedCount}</strong>
          </div>
          <div className="kpi-box">
            <small>Overdue</small>
            <strong>{overdueCount}</strong>
          </div>
        </div>

        <div className="controls" style={{ marginTop: 14 }}>
          {[1, 2, 3].map((num, idx) => (
            <span key={num} className="badge neutral">
              Phase {num} Approved: {phaseApprovedCounts[idx]}/{totalBatches}
            </span>
          ))}
        </div>
      </section>

      {showCreator && (
        <section className="card">
          <p className="eyebrow">NEW EL PROJECT BATCH</p>
          <h2>Assign Exactly 3 Students</h2>
          <form onSubmit={handleCreateBatch} className="table-list">
            <div className="controls">
              <label className="field">
                Batch Code
                <input
                  type="text"
                  required
                  value={batchCode}
                  onChange={(e) => setBatchCode(e.target.value)}
                />
              </label>
              <label className="field" style={{ flex: 1 }}>
                Project Title
                <input
                  type="text"
                  required
                  placeholder="e.g. 4-Bit Arithmetic & Logic Trainer Prototype"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                />
              </label>
            </div>

            <label className="field">
              Project Description
              <textarea
                rows={2}
                placeholder="Scope, hardware/simulator target, and expected deliverable..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </label>

            <div className="controls">
              <label className="field" style={{ flex: 1 }}>
                Faculty Mentor Name
                <input
                  type="text"
                  value={mentorName}
                  onChange={(e) => setMentorName(e.target.value)}
                />
              </label>
              <label className="field" style={{ flex: 1 }}>
                Faculty Mentor Email
                <input
                  type="email"
                  value={mentorEmail}
                  onChange={(e) => setMentorEmail(e.target.value)}
                />
              </label>
              <label className="field">
                Start Date
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                />
              </label>
              <label className="field">
                Final Deadline
                <input
                  type="date"
                  required
                  value={deadline}
                  onChange={(e) => setDeadline(e.target.value)}
                />
              </label>
            </div>

            <div className="topic-item">
              <strong>Team Members (3 unique RVCE students required)</strong>
              {[0, 1, 2].map((idx) => {
                const stu = students[idx as 0 | 1 | 2];
                return (
                  <div key={idx} className="controls" style={{ marginTop: 8 }}>
                    <span className="badge neutral">Student {idx + 1}</span>
                    <input
                      type="text"
                      required
                      placeholder="Full name"
                      value={stu.name}
                      onChange={(e) =>
                        updateStudent(idx as 0 | 1 | 2, { name: e.target.value })
                      }
                    />
                    <input
                      type="email"
                      required
                      placeholder="student@rvce.edu.in"
                      style={{ flex: 1 }}
                      value={stu.email}
                      onChange={(e) =>
                        updateStudent(idx as 0 | 1 | 2, { email: e.target.value })
                      }
                    />
                    <select
                      aria-label={`Student ${idx + 1} department`}
                      value={stu.department}
                      onChange={(e) =>
                        updateStudent(idx as 0 | 1 | 2, { department: e.target.value })
                      }
                    >
                      <option value="CSE">CSE</option>
                      <option value="CD">CD</option>
                      <option value="CY">CY</option>
                      <option value="AIML">AIML</option>
                    </select>
                  </div>
                );
              })}
            </div>

            {formError && (
              <div className="notice danger" role="alert">
                <p>{formError}</p>
              </div>
            )}

            <div className="controls">
              <button type="submit">Create EL Batch</button>
              <button
                type="button"
                className="secondary"
                onClick={() => setShowCreator(false)}
              >
                Cancel
              </button>
            </div>
          </form>
        </section>
      )}

      <section className="card">
        <div className="controls">
          <label className="field" style={{ flex: 1 }}>
            Search batches or students
            <input
              type="search"
              placeholder="Search batch code, title, mentor, or student email..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </label>
          <label className="field">
            Filter
            <select
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(
                  e.target.value as 'ALL' | 'in-progress' | 'awaiting' | 'approved' | 'overdue',
                )
              }
            >
              <option value="ALL">All batches</option>
              <option value="in-progress">In progress</option>
              <option value="awaiting">Awaiting review</option>
              <option value="approved">Approved</option>
              <option value="overdue">Overdue</option>
            </select>
          </label>
        </div>
      </section>

      {loading ? (
        <section className="card">
          <p style={{ margin: 0 }}>Loading EL batches...</p>
        </section>
      ) : filteredBatches.length === 0 ? (
        <section className="card">
          <h2>No EL project batches yet</h2>
          <p style={{ margin: 0 }}>
            Click <strong>+ Create 3-Student Batch</strong> above to assign 3 students and
            begin tracking their 3 review phases.
          </p>
        </section>
      ) : (
        <div className="split-grid">
          <section className="card" style={{ margin: 0 }}>
            <p className="eyebrow">BATCHES ({filteredBatches.length})</p>
            <div className="table-list">
              {filteredBatches.map((batch) => (
                <button
                  key={batch.id}
                  type="button"
                  className={`chapter-btn ${selectedBatchId === batch.id ? 'active' : ''}`}
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'flex-start',
                  }}
                  onClick={() => setSelectedBatchId(batch.id)}
                >
                  <div className="topic-meta">
                    <span className="badge">{batch.batchCode}</span>
                    {isBatchApproved(batch) && (
                      <span className="badge success">Approved</span>
                    )}
                    {isBatchOverdue(batch) && (
                      <span className="badge warn">Overdue</span>
                    )}
                  </div>
                  <strong>{batch.title}</strong>
                  <small>
                    {batch.students.map((s) => s.name).join(' · ')}
                  </small>
                </button>
              ))}
            </div>
          </section>

          {selectedBatch && (
            <section className="card" style={{ margin: 0 }}>
              <div className="controls" style={{ justifyContent: 'space-between' }}>
                <div>
                  <span className="badge">{selectedBatch.batchCode}</span>{' '}
                  <span className="badge neutral">Mentor: {selectedBatch.mentorName}</span>
                </div>
                <button
                  type="button"
                  className="ghost"
                  onClick={() => handleDeleteBatch(selectedBatch)}
                >
                  Delete batch
                </button>
              </div>

              <h2 style={{ marginTop: 10 }}>{selectedBatch.title}</h2>
              <p>{selectedBatch.description || 'No description provided.'}</p>

              <div className="topic-item" style={{ marginBottom: 16 }}>
                <strong>3-Student Team</strong>
                <ul style={{ margin: '6px 0 0', paddingLeft: 18 }}>
                  {selectedBatch.students.map((stu) => (
                    <li key={stu.email}>
                      {stu.name} ({stu.department}) — <code>{stu.email}</code>
                    </li>
                  ))}
                </ul>
              </div>

              {reviewNotice && (
                <div className="notice" role="status">
                  <p>{reviewNotice}</p>
                </div>
              )}

              <h3>3-Phase Review Timeline</h3>
              <div className="table-list">
                {selectedBatch.phases.map((phase, idx) => {
                  const phaseIdx = idx as 0 | 1 | 2;
                  return (
                    <div key={phase.phaseNumber} className="topic-item">
                      <div className="controls" style={{ justifyContent: 'space-between' }}>
                        <span
                          className={`badge ${
                            phase.status === 'Approved'
                              ? 'success'
                              : phase.status === 'Revision Required'
                                ? 'warn'
                                : 'neutral'
                          }`}
                        >
                          {phase.status}
                        </span>
                        <small>Deadline: {phase.deadline || 'TBD'}</small>
                      </div>

                      <div className="controls" style={{ marginTop: 8 }}>
                        <label className="field" style={{ flex: 1 }}>
                          Phase Title
                          <input
                            type="text"
                            value={phase.title}
                            onChange={(e) =>
                              updatePhase(selectedBatch, phaseIdx, {
                                title: e.target.value,
                              })
                            }
                          />
                        </label>
                        <label className="field">
                          Status
                          <select
                            value={phase.status}
                            onChange={(e) =>
                              updatePhase(selectedBatch, phaseIdx, {
                                status: e.target.value as ELPhaseStatus,
                              })
                            }
                          >
                            {PHASE_STATUSES.map((st) => (
                              <option key={st} value={st}>
                                {st}
                              </option>
                            ))}
                          </select>
                        </label>
                      </div>

                      <label className="field">
                        Objectives
                        <textarea
                          rows={2}
                          value={phase.objectives}
                          onChange={(e) =>
                            updatePhase(selectedBatch, phaseIdx, {
                              objectives: e.target.value,
                            })
                          }
                        />
                      </label>

                      <div className="controls">
                        <label className="field" style={{ flex: 1 }}>
                          Student Submission Notes / Summary
                          <input
                            type="text"
                            placeholder="Paste student link or submission summary..."
                            value={phase.submissionSummary}
                            onChange={(e) =>
                              updatePhase(selectedBatch, phaseIdx, {
                                submissionSummary: e.target.value,
                              })
                            }
                          />
                        </label>
                        <label className="field">
                          Attachment / Repo URL
                          <input
                            type="text"
                            placeholder="https://... or filename"
                            value={phase.attachmentUrlOrName}
                            onChange={(e) =>
                              updatePhase(selectedBatch, phaseIdx, {
                                attachmentUrlOrName: e.target.value,
                              })
                            }
                          />
                        </label>
                      </div>

                      <div className="controls">
                        <label className="field" style={{ flex: 1 }}>
                          Faculty Feedback
                          <textarea
                            rows={2}
                            placeholder="Review notes or required revisions..."
                            value={phase.facultyFeedback}
                            onChange={(e) =>
                              updatePhase(selectedBatch, phaseIdx, {
                                facultyFeedback: e.target.value,
                              })
                            }
                          />
                        </label>
                        <label className="field">
                          Marks (/{phase.maxMarks})
                          <input
                            type="number"
                            min={0}
                            max={phase.maxMarks}
                            value={phase.marks ?? ''}
                            onChange={(e) =>
                              updatePhase(selectedBatch, phaseIdx, {
                                marks:
                                  e.target.value === '' ? null : Number(e.target.value),
                              })
                            }
                          />
                        </label>
                      </div>

                      <div className="controls">
                        <button
                          type="button"
                          className="secondary"
                          onClick={() =>
                            updatePhase(
                              selectedBatch,
                              phaseIdx,
                              { status: 'Under Review' },
                              `Phase ${phase.phaseNumber} marked Under Review.`,
                            )
                          }
                        >
                          Mark Under Review
                        </button>
                        <button
                          type="button"
                          className="secondary"
                          onClick={() =>
                            updatePhase(
                              selectedBatch,
                              phaseIdx,
                              { status: 'Revision Required' },
                              `Requested revision on Phase ${phase.phaseNumber}.`,
                            )
                          }
                        >
                          Request Revision
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            updatePhase(
                              selectedBatch,
                              phaseIdx,
                              { status: 'Approved' },
                              `Phase ${phase.phaseNumber} approved!`,
                            )
                          }
                        >
                          Approve Phase
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </div>
      )}
    </FacultyRoleGate>
  );
}
