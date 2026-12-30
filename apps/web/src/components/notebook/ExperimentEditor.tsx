import { useEffect, useRef, useState, type FormEvent } from 'react';
import { LAB_MANUAL_EXPERIMENTS } from '../../content/labManual';
import { getActiveSnapshot } from '../../services/snapshot';
import type { LabNotebookEntry } from '../../types/domain';

const NOTEBOOK_PREFILL_KEY = 'adld_notebook_prefill_v1';

interface ExperimentEditorProps {
  initialEntry: LabNotebookEntry | null;
  onSave: (entry: LabNotebookEntry) => Promise<void>;
  onCancelEdit: () => void;
}

function makeBlankEntry(): LabNotebookEntry {
  return {
    id: `nb-${Date.now()}`,
    experimentNumber: 'Exp 1',
    experimentTitle: '',
    date: new Date().toISOString().slice(0, 10),
    icsUsed: '',
    status: 'in-progress',
    aim: '',
    components: '',
    circuitDetails: '',
    truthTableNotes: '',
    observations: '',
    results: '',
    snapshot: getActiveSnapshot(),
    updatedAt: new Date().toISOString(),
  };
}

function readPrefilledEntry(): LabNotebookEntry | null {
  try {
    const raw = window.sessionStorage.getItem(NOTEBOOK_PREFILL_KEY);
    if (!raw) return null;
    window.sessionStorage.removeItem(NOTEBOOK_PREFILL_KEY);
    const parsed = JSON.parse(raw) as Partial<LabNotebookEntry>;
    return {
      ...makeBlankEntry(),
      experimentNumber: parsed.experimentNumber || 'Exp 1',
      experimentTitle: parsed.experimentTitle || '',
      icsUsed: parsed.icsUsed || '',
      date: parsed.date || new Date().toISOString().slice(0, 10),
      aim: parsed.aim || '',
      components: parsed.components || '',
      circuitDetails: parsed.circuitDetails || '',
      truthTableNotes: parsed.truthTableNotes || '',
      observations: parsed.observations || '',
    };
  } catch {
    return null;
  }
}

export function ExperimentEditor({
  initialEntry,
  onSave,
  onCancelEdit,
}: ExperimentEditorProps) {
  const [draft, setDraft] = useState<LabNotebookEntry>(
    () => initialEntry ?? makeBlankEntry(),
  );
  const prevInitialRef = useRef<LabNotebookEntry | null>(initialEntry ?? null);
  const [templateKey, setTemplateKey] = useState<string>(LAB_MANUAL_EXPERIMENTS[0]?.key ?? 'exp-1');
  const [templateNotice, setTemplateNotice] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (initialEntry) {
      setDraft(initialEntry);
      setTemplateNotice(null);
    } else {
      const prefilled = readPrefilledEntry();
      if (prefilled) {
        setDraft(prefilled);
        setTemplateNotice(`Pre-filled ${prefilled.experimentNumber} from Lab Preparation.`);
      } else if (prevInitialRef.current) {
        setDraft(makeBlankEntry());
        setTemplateNotice(null);
      }
    }
    prevInitialRef.current = initialEntry ?? null;
    setError(null);
  }, [initialEntry]);

  function applyManualTemplate() {
    const target = LAB_MANUAL_EXPERIMENTS.find((item) => item.key === templateKey);
    if (!target) return;
    setDraft((prev) => ({
      ...prev,
      experimentNumber: target.notebookTemplate.experimentNumber,
      experimentTitle: target.notebookTemplate.experimentTitle,
      icsUsed: target.notebookTemplate.icsUsed,
      aim: target.notebookTemplate.aim,
      components: target.notebookTemplate.components,
      circuitDetails: target.notebookTemplate.circuitDetails,
      truthTableNotes: target.notebookTemplate.truthTableNotes,
    }));
    setTemplateNotice(`Loaded CS234AI manual template for ${target.code}.`);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (!draft.experimentTitle.trim()) {
      setError('Experiment name is required.');
      return;
    }
    if (!draft.aim.trim()) {
      setError('Please enter the experiment aim.');
      return;
    }

    setSaving(true);
    await onSave({
      ...draft,
      updatedAt: new Date().toISOString(),
    });
    setSaving(false);
    setDraft(makeBlankEntry());
  }

  return (
    <section className="card no-print">
      <div className="controls" style={{ justifyContent: 'space-between', marginBottom: 12 }}>
        <div>
          <p className="eyebrow">LAB ENTRY EDITOR</p>
          <h2 style={{ margin: 0 }}>
            {initialEntry ? `Edit ${initialEntry.experimentNumber}` : 'New Experiment Entry'}
          </h2>
        </div>
        {initialEntry && (
          <button type="button" className="secondary" onClick={onCancelEdit}>
            Cancel edit
          </button>
        )}
      </div>

      {!initialEntry && (
        <div
          className="controls"
          style={{
            marginBottom: 14,
            padding: 12,
            borderRadius: 'var(--r-sm)',
            background: 'var(--bg-soft)',
            alignItems: 'flex-end',
          }}
        >
          <label className="field" style={{ flex: '1 1 280px', marginBottom: 0 }}>
            <span>CS234AI Lab Manual Template (Exp 1–7 & Exp 8–10 CPU Design)</span>
            <select
              value={templateKey}
              onChange={(e) => setTemplateKey(e.target.value)}
            >
              {LAB_MANUAL_EXPERIMENTS.map((exp) => (
                <option key={exp.key} value={exp.key}>
                  {exp.code} — {exp.title}
                </option>
              ))}
            </select>
          </label>
          <button type="button" className="secondary" onClick={applyManualTemplate}>
            Load manual template
          </button>
        </div>
      )}

      {templateNotice && (
        <div className="notice success" role="status" style={{ marginBottom: 12 }}>
          <p>{templateNotice}</p>
        </div>
      )}

      <form onSubmit={handleSubmit} className="table-list">
        <div className="controls">
          <label className="field">
            Experiment #
            <input
              type="text"
              value={draft.experimentNumber}
              onChange={(e) => setDraft({ ...draft, experimentNumber: e.target.value })}
            />
          </label>
          <label className="field" style={{ flex: 1 }}>
            Experiment Name
            <input
              type="text"
              required
              placeholder="e.g. Ring and Johnson Counters"
              value={draft.experimentTitle}
              onChange={(e) => setDraft({ ...draft, experimentTitle: e.target.value })}
            />
          </label>
          <label className="field">
            Date
            <input
              type="date"
              required
              value={draft.date}
              onChange={(e) => setDraft({ ...draft, date: e.target.value })}
            />
          </label>
        </div>

        <div className="controls">
          <label className="field" style={{ flex: 1 }}>
            ICs Used
            <input
              type="text"
              placeholder="e.g. 7476, 7400, 7483"
              value={draft.icsUsed}
              onChange={(e) => setDraft({ ...draft, icsUsed: e.target.value })}
            />
          </label>

          <label className="field">
            Completion Status
            <select
              value={draft.status}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  status: e.target.value as LabNotebookEntry['status'],
                })
              }
            >
              <option value="in-progress">In progress</option>
              <option value="completed">Completed</option>
            </select>
          </label>
        </div>

        <label className="field">
          Aim
          <textarea
            rows={2}
            required
            placeholder="State the objective of the experiment..."
            value={draft.aim}
            onChange={(e) => setDraft({ ...draft, aim: e.target.value })}
          />
        </label>

        <label className="field">
          Components Required
          <textarea
            rows={2}
            placeholder="ICs, breadboard, patch cords, LEDs, trainer kit..."
            value={draft.components}
            onChange={(e) => setDraft({ ...draft, components: e.target.value })}
          />
        </label>

        <label className="field">
          Circuit Details
          <textarea
            rows={3}
            placeholder="Describe pin connections, clock source, active-LOW / feedback wiring..."
            value={draft.circuitDetails}
            onChange={(e) => setDraft({ ...draft, circuitDetails: e.target.value })}
          />
        </label>

        <label className="field">
          Truth Tables / State Sequence
          <textarea
            rows={3}
            className="mono"
            placeholder="Clock 0: 1000 -> Clock 1: 0100 -> Clock 2: 0010..."
            value={draft.truthTableNotes}
            onChange={(e) => setDraft({ ...draft, truthTableNotes: e.target.value })}
          />
        </label>

        <label className="field">
          Observations
          <textarea
            rows={3}
            placeholder="Measured outputs, waveform behavior, any debugging steps..."
            value={draft.observations}
            onChange={(e) => setDraft({ ...draft, observations: e.target.value })}
          />
        </label>

        <label className="field">
          Results
          <textarea
            rows={2}
            placeholder="Final verified result..."
            value={draft.results}
            onChange={(e) => setDraft({ ...draft, results: e.target.value })}
          />
        </label>

        <div className="topic-item">
          <div className="controls" style={{ justifyContent: 'space-between' }}>
            <strong>Simulator Snapshot Attachment</strong>
            <div className="controls" style={{ gap: 8 }}>
              <button
                type="button"
                className="secondary"
                onClick={() => setDraft({ ...draft, snapshot: getActiveSnapshot() })}
              >
                Pull active simulator snapshot
              </button>
              {draft.snapshot && (
                <button
                  type="button"
                  className="ghost"
                  onClick={() => setDraft({ ...draft, snapshot: null })}
                >
                  Detach snapshot
                </button>
              )}
            </div>
          </div>

          {draft.snapshot ? (
            <p style={{ margin: '6px 0 0', fontSize: 13 }}>
              Attached: <strong>{draft.snapshot.simulatorTitle}</strong> (
              {draft.snapshot.stateSummary})
            </p>
          ) : (
            <p style={{ margin: '6px 0 0', fontSize: 13 }}>
              No snapshot attached. Capture one from any Virtual Lab simulator first if
              needed.
            </p>
          )}
        </div>

        {error && (
          <div className="notice danger" role="alert">
            <p>{error}</p>
          </div>
        )}

        <div className="controls">
          <button type="submit" disabled={saving}>
            {saving ? 'Saving...' : initialEntry ? 'Update notebook entry' : 'Save entry'}
          </button>
        </div>
      </form>
    </section>
  );
}
