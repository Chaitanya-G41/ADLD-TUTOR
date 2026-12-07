import { useState } from 'react';
import { Link } from 'react-router-dom';
import { findMisconception, misconceptions } from '../../content';
import type { MisconceptionCellMetric } from '../../types/domain';

interface MisconceptionHeatmapProps {
  cells: MisconceptionCellMetric[];
  unitFilter: number | 'ALL';
  topicFilter: string;
}

export function MisconceptionHeatmap({
  cells,
  unitFilter,
  topicFilter,
}: MisconceptionHeatmapProps) {
  const [selectedCell, setSelectedCell] = useState<MisconceptionCellMetric | null>(null);

  const visibleCells = cells
    .filter((c) => (unitFilter === 'ALL' ? true : c.unit === unitFilter))
    .filter((c) => (topicFilter === 'ALL' ? true : c.topicId === topicFilter));

  const topicIds = Array.from(new Set(visibleCells.map((c) => c.topicId)));
  const activeCard = selectedCell
    ? findMisconception(selectedCell.misconceptionId)
    : null;

  return (
    <section className="card">
      <p className="eyebrow">MISCONCEPTION HEATMAP</p>
      <h2>Topic × Misconception Distribution</h2>
      <p>
        Uses Phase 2 misconception definitions from <code>content/seed/misconceptions.json</code>.
        Click any populated cell to inspect affected student counts, linked questions, and
        recommended revision topics.
      </p>

      {visibleCells.length === 0 ? (
        <div className="notice" role="status">
          <p>
            No misconception heatmap data matches the current filters yet. Once student
            attempts are recorded by the backend (or preview dataset is loaded), topic
            hotspots appear here.
          </p>
        </div>
      ) : (
        <div className="kmap-wrap">
          <table className="heatmap-table" aria-label="Misconception heatmap">
            <thead>
              <tr>
                <th scope="col">Topic</th>
                {misconceptions.map((card) => (
                  <th scope="col" key={card.id} className="mono" title={card.title}>
                    {card.id}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {topicIds.map((topicId) => (
                <tr key={topicId}>
                  <th scope="row" className="mono">
                    {topicId}
                  </th>
                  {misconceptions.map((card) => {
                    const match = visibleCells.find(
                      (c) => c.topicId === topicId && c.misconceptionId === card.id,
                    );
                    if (!match) {
                      return (
                        <td key={card.id} className="heatmap-empty">
                          —
                        </td>
                      );
                    }
                    const isSelected =
                      selectedCell?.topicId === match.topicId &&
                      selectedCell?.misconceptionId === match.misconceptionId;
                    return (
                      <td key={card.id}>
                        <button
                          type="button"
                          className={`heatmap-cell sev-${match.severity} ${
                            isSelected ? 'selected' : ''
                          }`}
                          onClick={() => setSelectedCell(match)}
                          aria-pressed={isSelected}
                        >
                          <strong className="mono">{match.percentage}%</strong>
                          <small>
                            {match.affectedStudents}/{match.totalAttemptedStudents} students
                          </small>
                          <span className="badge neutral">{match.severity}</span>
                        </button>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {selectedCell && (
        <div className="topic-item" style={{ marginTop: 16 }}>
          <div className="controls" style={{ justifyContent: 'space-between' }}>
            <div className="topic-meta">
              <span className="badge warn">
                {selectedCell.misconceptionId} ({selectedCell.severity})
              </span>
              <span className="badge neutral">{selectedCell.topicId}</span>
            </div>
            <button
              type="button"
              className="secondary"
              onClick={() => setSelectedCell(null)}
            >
              Close detail
            </button>
          </div>

          <h3 style={{ marginTop: 8 }}>
            {activeCard?.title ?? selectedCell.misconceptionId}
          </h3>
          {activeCard && <p style={{ margin: '0 0 8px' }}>{activeCard.explanation}</p>}
          <p style={{ margin: '0 0 8px' }}>
            <strong>Affected students:</strong> {selectedCell.affectedStudents} of{' '}
            {selectedCell.totalAttemptedStudents} ({selectedCell.percentage}%)
          </p>
          <p style={{ margin: '0 0 10px' }}>
            <strong>Associated questions:</strong>{' '}
            {selectedCell.questionIds.length > 0
              ? selectedCell.questionIds.join(', ')
              : 'None linked yet'}
          </p>
          <Link
            className="button"
            to={`/topic/${selectedCell.topicId}?step=learn`}
          >
            Recommended revision: Open {selectedCell.topicId}
          </Link>
        </div>
      )}
    </section>
  );
}
