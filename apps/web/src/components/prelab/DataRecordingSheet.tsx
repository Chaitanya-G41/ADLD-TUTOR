import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type { LabManualExperiment } from '../../content/labManual';
import { fetchDataRecords, saveDataRecord } from '../../services/prelab';
import type { DataRecordEntry, DataRecordRow } from '../../types/domain';

function makeEntryFromExperiment(exp?: LabManualExperiment): DataRecordEntry {
  return {
    id: `rec-${Date.now()}`,
    experimentNumber: exp?.code ?? 'Exp 01',
    experimentTitle: exp?.title ?? '',
    icUsed: exp?.icsUsed ?? '7400, 7408',
    date: new Date().toISOString().slice(0, 10),
    status: 'draft',
    rows: exp?.defaultSheetRows
      ? exp.defaultSheetRows.map((row) => ({ ...row }))
      : [
          { inputs: '0, 0', expectedOutput: '', observedOutput: '' },
          { inputs: '0, 1', expectedOutput: '', observedOutput: '' },
          { inputs: '1, 0', expectedOutput: '', observedOutput: '' },
          { inputs: '1, 1', expectedOutput: '', observedOutput: '' },
        ],
    observations: '',
    updatedAt: new Date().toISOString(),
  };
}

export function DataRecordingSheet({
  selectedExperiment,
}: {
  selectedExperiment?: LabManualExperiment;
}) {
  const navigate = useNavigate();
  const [records, setRecords] = useState<DataRecordEntry[]>([]);
  const [draft, setDraft] = useState<DataRecordEntry>(() =>
    makeEntryFromExperiment(selectedExperiment),
  );
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchDataRecords().then(setRecords);
  }, []);

  useEffect(() => {
    if (!selectedExperiment) return;
    setDraft(makeEntryFromExperiment(selectedExperiment));
    setStatusMessage(null);
    setError(null);
  }, [selectedExperiment]);

  function updateRow(idx: number, field: keyof DataRecordRow, value: string) {
    setDraft((prev) => ({
      ...prev,
      rows: prev.rows.map((row, i) => (i === idx ? { ...row, [field]: value } : row)),
    }));
  }

  async function handleSave(status: 'draft' | 'saved') {
    setError(null);
    setStatusMessage(null);
    if (!draft.experimentTitle.trim()) {
      setError('Enter the experiment title before saving.');
      return;
    }
    const nextEntry: DataRecordEntry = {
      ...draft,
      status,
      updatedAt: new Date().toISOString(),
    };
    const { records: nextList, syncedToBackend, error: saveError } = await saveDataRecord(
      nextEntry,
    );
    setRecords(nextList);
    if (!syncedToBackend) {
      setError(saveError ?? 'Could not save data sheet.');
      return;
    }
    setDraft(nextEntry);
    setStatusMessage(
      status === 'draft'
        ? 'Observation sheet draft saved.'
        : 'Observation sheet saved and synced to Lab Preparation Passport.',
    );
  }

  function handleSendToNotebook() {
    const formattedRows = draft.rows
      .map(
        (r) =>
          `${r.inputs} -> Expected: ${r.expectedOutput || '—'} | Observed: ${r.observedOutput || 'pending'}`,
      )
      .join('\n');
    const tpl = selectedExperiment?.notebookTemplate;
    window.sessionStorage.setItem(
      'adld_notebook_prefill_v1',
      JSON.stringify({
        experimentNumber: draft.experimentNumber,
        experimentTitle: draft.experimentTitle || tpl?.experimentTitle || '',
        icsUsed: draft.icUsed || tpl?.icsUsed || '',
        date: draft.date,
        aim: tpl?.aim ?? '',
        components: tpl?.components ?? '',
        circuitDetails: tpl?.circuitDetails ?? '',
        truthTableNotes: formattedRows || tpl?.truthTableNotes || '',
        observations: draft.observations,
      }),
    );
    navigate('/lab-notebook');
  }

  return (
    <section className="card">
      <div className="controls" style={{ justifyContent: 'space-between', marginBottom: 12 }}>
        <div>
          <p className="eyebrow">DATA RECORDING SHEET</p>
          <h2 style={{ margin: 0 }}>Structured Lab Observation Sheet</h2>
        </div>
        <div className="controls no-print" style={{ gap: 8 }}>
          <button
            type="button"
            className="secondary"
            onClick={() => {
              setDraft(makeEntryFromExperiment(selectedExperiment));
              setStatusMessage(null);
              setError(null);
            }}
          >
            + Reset sheet
          </button>
          <button type="button" className="secondary" onClick={handleSendToNotebook}>
            Send to Lab Notebook →
          </button>
          <button type="button" className="secondary" onClick={() => window.print()}>
            Print sheet
          </button>
        </div>
      </div>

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
          Experiment Title
          <input
            type="text"
            placeholder="e.g. Realization of 4-bit adder/subtractor using 7483"
            value={draft.experimentTitle}
            onChange={(e) => setDraft({ ...draft, experimentTitle: e.target.value })}
          />
        </label>
        <label className="field">
          IC(s) Used
          <input
            type="text"
            value={draft.icUsed}
            onChange={(e) => setDraft({ ...draft, icUsed: e.target.value })}
          />
        </label>
        <label className="field">
          Date
          <input
            type="date"
            value={draft.date}
            onChange={(e) => setDraft({ ...draft, date: e.target.value })}
          />
        </label>
      </div>

      <div className="kmap-wrap" style={{ marginTop: 16 }}>
        <table className="truth-table" style={{ maxWidth: '100%' }}>
          <thead>
            <tr>
              <th>Input Combinations</th>
              <th>Expected Output</th>
              <th>Observed Output</th>
              <th className="no-print">Action</th>
            </tr>
          </thead>
          <tbody>
            {draft.rows.map((row, idx) => (
              <tr key={idx}>
                <td>
                  <input
                    type="text"
                    className="mono"
                    aria-label={`Row ${idx + 1} inputs`}
                    value={row.inputs}
                    onChange={(e) => updateRow(idx, 'inputs', e.target.value)}
                  />
                </td>
                <td>
                  <input
                    type="text"
                    className="mono"
                    aria-label={`Row ${idx + 1} expected`}
                    value={row.expectedOutput}
                    onChange={(e) => updateRow(idx, 'expectedOutput', e.target.value)}
                  />
                </td>
                <td>
                  <input
                    type="text"
                    className="mono"
                    aria-label={`Row ${idx + 1} observed`}
                    value={row.observedOutput}
                    onChange={(e) => updateRow(idx, 'observedOutput', e.target.value)}
                  />
                </td>
                <td className="no-print">
                  <button
                    type="button"
                    className="ghost"
                    onClick={() =>
                      setDraft((prev) => ({
                        ...prev,
                        rows: prev.rows.filter((_, i) => i !== idx),
                      }))
                    }
                  >
                    Remove
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="controls no-print" style={{ marginTop: 10 }}>
        <button
          type="button"
          className="secondary"
          onClick={() =>
            setDraft((prev) => ({
              ...prev,
              rows: [
                ...prev.rows,
                { inputs: '', expectedOutput: '', observedOutput: '' },
              ],
            }))
          }
        >
          + Add row
        </button>
      </div>

      <label className="field" style={{ marginTop: 14 }}>
        Observations &amp; Verification Notes
        <textarea
          rows={3}
          placeholder="Record discrepancies, pin voltage checks, or active-LOW output notes..."
          value={draft.observations}
          onChange={(e) => setDraft({ ...draft, observations: e.target.value })}
        />
      </label>

      {error && (
        <div className="notice danger" role="alert">
          <p>{error}</p>
        </div>
      )}
      {statusMessage && (
        <div className="notice success" role="status">
          <p>{statusMessage}</p>
        </div>
      )}

      <div className="controls no-print" style={{ marginTop: 14 }}>
        <button type="button" className="secondary" onClick={() => handleSave('draft')}>
          Save draft
        </button>
        <button type="button" onClick={() => handleSave('saved')}>
          Save data sheet
        </button>
      </div>

      {records.length > 0 && (
        <div className="no-print" style={{ marginTop: 20 }}>
          <h3>Saved Data Sheets ({records.length})</h3>
          <div className="table-list">
            {records.map((rec) => (
              <button
                key={rec.id}
                type="button"
                className="chapter-btn"
                onClick={() => setDraft(rec)}
              >
                <span className={`badge ${rec.status === 'saved' ? 'success' : 'neutral'}`}>
                  {rec.status}
                </span>
                <strong>{rec.experimentNumber}</strong>
                <span>{rec.experimentTitle}</span>
                <small>{rec.date}</small>
              </button>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
