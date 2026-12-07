import type { ELProjectBatch, ELReviewPhase } from '../types/domain';
import { addLocalNotification } from './notifications';

const PROJECTS_KEY = 'adld_el_project_batches_v1';

function readStored(): ELProjectBatch[] {
  const raw = localStorage.getItem(PROJECTS_KEY);
  if (!raw) return [];
  try {
    return JSON.parse(raw) as ELProjectBatch[];
  } catch {
    return [];
  }
}

function writeStored(batches: ELProjectBatch[]): void {
  localStorage.setItem(PROJECTS_KEY, JSON.stringify(batches));
}

export function createDefaultPhases(deadline: string): [
  ELReviewPhase,
  ELReviewPhase,
  ELReviewPhase,
] {
  const now = new Date().toISOString();
  return [
    {
      phaseNumber: 1,
      title: 'Phase 1 — Problem Identification & Design',
      objectives:
        'Define ADLD/CO problem scope, block diagram, IC selection, and simulation plan.',
      deadline,
      submissionSummary: '',
      attachmentUrlOrName: '',
      facultyFeedback: '',
      status: 'Not Started',
      marks: null,
      maxMarks: 10,
      updatedAt: now,
    },
    {
      phaseNumber: 2,
      title: 'Phase 2 — Implementation & Testing',
      objectives:
        'Build circuit/Verilog/simulator prototype, record truth tables, and verify edge cases.',
      deadline,
      submissionSummary: '',
      attachmentUrlOrName: '',
      facultyFeedback: '',
      status: 'Not Started',
      marks: null,
      maxMarks: 20,
      updatedAt: now,
    },
    {
      phaseNumber: 3,
      title: 'Phase 3 — Final Demonstration & Documentation',
      objectives:
        'Live hardware/virtual lab demo, viva Q&A, and final technical report submission.',
      deadline,
      submissionSummary: '',
      attachmentUrlOrName: '',
      facultyFeedback: '',
      status: 'Not Started',
      marks: null,
      maxMarks: 20,
      updatedAt: now,
    },
  ];
}

export async function fetchProjectBatches(): Promise<{
  batches: ELProjectBatch[];
  fromBackend: boolean;
}> {
  try {
    const response = await fetch('/api/faculty/projects', { credentials: 'include' });
    const ct = response.headers.get('content-type') ?? '';
    if (response.ok && ct.includes('application/json')) {
      const batches = (await response.json()) as ELProjectBatch[];
      return { batches, fromBackend: true };
    }
  } catch {
    // Backend EL Project endpoints live on Chaitanya's Phase 4 track.
  }
  return { batches: readStored(), fromBackend: false };
}

export async function saveProjectBatch(
  batch: ELProjectBatch,
): Promise<ELProjectBatch[]> {
  try {
    await fetch('/api/faculty/projects', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(batch),
    });
  } catch {
    // Fall back to local store while backend is pending.
  }

  const current = readStored();
  const exists = current.some((b) => b.id === batch.id);
  const next = exists
    ? current.map((b) => (b.id === batch.id ? batch : b))
    : [batch, ...current];
  writeStored(next);

  addLocalNotification({
    kind: 'lab-update',
    title: `EL Batch ${batch.batchCode} updated`,
    message: `${batch.title} — review status updated.`,
    targetRoute: '/faculty/projects',
  });

  return next;
}

export function deleteProjectBatch(id: string): ELProjectBatch[] {
  const next = readStored().filter((b) => b.id !== id);
  writeStored(next);
  return next;
}
