import { useEffect, useState } from 'react';
import {
  deleteNotebookEntry,
  fetchNotebookEntries,
  saveNotebookEntry,
} from '../../services/notebook';
import type { LabNotebookEntry } from '../../types/domain';
import { ExperimentEditor } from './ExperimentEditor';
import { ExperimentEntry } from './ExperimentEntry';

export function LabNotebook() {
  const [entries, setEntries] = useState<LabNotebookEntry[]>([]);
  const [fromBackend, setFromBackend] = useState(false);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<LabNotebookEntry | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchNotebookEntries().then((res) => {
      setEntries(res.entries);
      setFromBackend(res.fromBackend);
      if (res.error) setError(res.error);
      setLoading(false);
    });
  }, []);

  async function handleSave(entry: LabNotebookEntry) {
    setError(null);
    setStatusMessage(null);
    const res = await saveNotebookEntry(entry, entries);
    if (!res.ok) {
      setError(res.error ?? 'Failed to save notebook entry to backend.');
      return;
    }
    setEntries(res.entries);
    setEditing(null);
    setStatusMessage(`Saved ${entry.experimentNumber}: ${entry.experimentTitle}`);
  }

  async function handleDelete(id: string) {
    setError(null);
    const res = await deleteNotebookEntry(id, entries);
    if (!res.ok) {
      setError(res.error ?? 'Failed to delete notebook entry.');
      return;
    }
    setEntries(res.entries);
    if (editing?.id === id) setEditing(null);
  }

  return (
    <>
      <div className="controls no-print" style={{ justifyContent: 'space-between' }}>
        <div>
          <p className="eyebrow">EXPERIMENT RECORD · PHASE 3</p>
          <h1>Student Lab Notebook</h1>
          <p>
            Maintain chronological ADLD lab records with truth tables, observations, and
            simulator snapshots.
          </p>
        </div>
        <div className="controls" style={{ gap: 8 }}>
          <span className={`badge ${fromBackend ? 'success' : 'warn'}`}>
            {fromBackend ? 'Backend /api/lab-notebook connected' : 'Backend /api/lab-notebook unavailable'}
          </span>
          <button type="button" className="secondary" onClick={() => window.print()}>
            Print all records
          </button>
        </div>
      </div>

      {error && (
        <div className="notice warn no-print" role="status">
          <p>{error}</p>
        </div>
      )}

      {statusMessage && (
        <div className="notice success no-print" role="status">
          <p>{statusMessage}</p>
        </div>
      )}

      <ExperimentEditor
        initialEntry={editing}
        onSave={handleSave}
        onCancelEdit={() => setEditing(null)}
      />

      <h2>Chronological Experiment History ({entries.length})</h2>
      {loading ? (
        <section className="card">
          <p style={{ margin: 0 }}>Loading lab notebook entries...</p>
        </section>
      ) : entries.length === 0 ? (
        <section className="card">
          <h3>No notebook entries yet</h3>
          <p style={{ margin: 0 }}>
            Create your first experiment entry above. Saved entries are ordered
            chronologically by date and include a print-ready view.
          </p>
        </section>
      ) : (
        entries.map((entry) => (
          <ExperimentEntry
            key={entry.id}
            entry={entry}
            onEdit={(target) => {
              setEditing(target);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onDelete={handleDelete}
          />
        ))
      )}
    </>
  );
}
