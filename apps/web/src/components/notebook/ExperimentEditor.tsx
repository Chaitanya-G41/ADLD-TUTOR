import { useEffect, useState, type FormEvent } from 'react';
import { getActiveSnapshot } from '../../services/snapshot';
import type { LabNotebookEntry } from '../../types/domain';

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

export function ExperimentEditor({
  initialEntry,
  onSave,
  onCancelEdit,
}: ExperimentEditorProps) {
  const [draft, setDraft] = useState<LabNotebookEntry>(
    () => initialEntry ?? makeBlankEntry(),
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setDraft(initialEntry ?? makeBlankEntry());
    setError(null);
  }, [initialEntry]);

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
