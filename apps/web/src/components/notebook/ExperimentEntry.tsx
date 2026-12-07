import type { LabNotebookEntry } from '../../types/domain';

interface ExperimentEntryProps {
  entry: LabNotebookEntry;
  onEdit: (entry: LabNotebookEntry) => void;
  onDelete: (id: string) => void;
}

export function ExperimentEntry({
  entry,
  onEdit,
  onDelete,
}: ExperimentEntryProps) {
  return (
    <article className="card">
      <div className="controls" style={{ justifyContent: 'space-between' }}>
        <div className="topic-meta">
          <span
            className={`badge ${
              entry.status === 'reviewed' || entry.status === 'completed'
                ? 'success'
                : 'warn'
            }`}
          >
            {entry.status}
          </span>
          <span className="badge neutral">{entry.experimentNumber}</span>
          <span className="badge neutral">ICs: {entry.icsUsed}</span>
        </div>
        <span className="mono" style={{ fontSize: 13 }}>
          {entry.date}
        </span>
      </div>

      <h2 style={{ marginTop: 10 }}>{entry.experimentTitle}</h2>

      <div className="table-list" style={{ gap: 10 }}>
        <div>
          <strong>Aim:</strong>
          <p style={{ margin: '2px 0 0', whiteSpace: 'pre-wrap' }}>{entry.aim || '—'}</p>
        </div>
        <div>
          <strong>Components Required:</strong>
          <p style={{ margin: '2px 0 0', whiteSpace: 'pre-wrap' }}>
            {entry.components || '—'}
          </p>
        </div>
        <div>
          <strong>Circuit Details:</strong>
          <p style={{ margin: '2px 0 0', whiteSpace: 'pre-wrap' }}>
            {entry.circuitDetails || '—'}
          </p>
        </div>
        <div>
          <strong>Truth Tables:</strong>
          <pre className="example-box mono" style={{ margin: '4px 0 0' }}>
            {entry.truthTableNotes || '—'}
          </pre>
        </div>
        <div>
          <strong>Observations:</strong>
          <p style={{ margin: '2px 0 0', whiteSpace: 'pre-wrap' }}>
            {entry.observations || '—'}
          </p>
        </div>
        <div>
          <strong>Results:</strong>
          <p style={{ margin: '2px 0 0', whiteSpace: 'pre-wrap' }}>
            {entry.results || '—'}
          </p>
        </div>
      </div>

      {entry.snapshot && (
        <details className="topic-item" style={{ marginTop: 12 }}>
          <summary style={{ cursor: 'pointer', fontWeight: 600 }}>
            Attached Simulator Snapshot · {entry.snapshot.simulatorTitle} (
            {entry.snapshot.stateSummary})
          </summary>
          <pre className="example-box mono" style={{ marginTop: 8 }}>
            {JSON.stringify(entry.snapshot.payload, null, 2)}
          </pre>
        </details>
      )}

      {entry.facultyRemarks && (
        <div className="notice success" style={{ marginTop: 12 }}>
          <p>
            <strong>Faculty Remarks:</strong> {entry.facultyRemarks}
          </p>
        </div>
      )}

      <div className="controls no-print" style={{ marginTop: 14 }}>
        <button type="button" className="secondary" onClick={() => onEdit(entry)}>
          Edit entry
        </button>
        <button type="button" className="secondary" onClick={() => window.print()}>
          Print record
        </button>
        <button type="button" className="ghost" onClick={() => onDelete(entry.id)}>
          Delete
        </button>
      </div>
    </article>
  );
}
