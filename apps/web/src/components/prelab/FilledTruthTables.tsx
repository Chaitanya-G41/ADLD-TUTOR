import { useEffect, useState } from 'react';
import {
  MANUAL_TRUTH_TABLES,
  type ManualTruthRow,
  type ManualTruthTable,
} from '../../content/manualTruthTables';

function SevenSegmentGraphic({ mask, digit }: { mask: string; digit: string }) {
  // mask is 'abcdefg' where '0' = ON (Common Anode active-LOW), '1' = OFF
  const on = (idx: number) => mask[idx] === '0';
  const color = (idx: number) => (on(idx) ? '#38e59d' : '#253942');
  const segs: Array<{ idx: number; x: number; y: number; w: number; h: number }> = [
    { idx: 0, x: 22, y: 10, w: 36, h: 7 }, // a
    { idx: 1, x: 59, y: 18, w: 7, h: 34 }, // b
    { idx: 2, x: 59, y: 60, w: 7, h: 34 }, // c
    { idx: 3, x: 22, y: 95, w: 36, h: 7 }, // d
    { idx: 4, x: 14, y: 60, w: 7, h: 34 }, // e
    { idx: 5, x: 14, y: 18, w: 7, h: 34 }, // f
    { idx: 6, x: 22, y: 52, w: 36, h: 7 }, // g
  ];

  return (
    <svg
      width="82"
      height="112"
      viewBox="0 0 80 112"
      role="img"
      aria-label={`7-segment display showing digit ${digit}`}
      style={{
        background: 'var(--bench-bg)',
        borderRadius: 8,
        border: '1px solid var(--bench-border)',
        flexShrink: 0,
      }}
    >
      {segs.map((s) => (
        <rect
          key={s.idx}
          x={s.x}
          y={s.y}
          width={s.w}
          height={s.h}
          rx={3}
          fill={color(s.idx)}
        />
      ))}
    </svg>
  );
}

function SingleManualTable({ table }: { table: ManualTruthTable }) {
  const [selectedIdx, setSelectedIdx] = useState<number>(0);

  useEffect(() => {
    setSelectedIdx(0);
  }, [table.id]);

  const activeRow: ManualTruthRow | undefined = table.rows[selectedIdx] ?? table.rows[0];

  return (
    <div className="topic-item" style={{ margin: '12px 0 0' }}>
      <div className="controls" style={{ justifyContent: 'space-between', marginBottom: 6 }}>
        <div>
          <strong style={{ fontSize: 15 }}>{table.title}</strong>
          <p style={{ margin: '4px 0 0', fontSize: 13 }}>{table.subtitle}</p>
        </div>
        <span className="badge neutral">{table.rows.length} rows</span>
      </div>

      {table.formulaNote && (
        <div className="notice" style={{ margin: '8px 0 10px' }}>
          <p className="mono" style={{ fontSize: 12.5 }}>
            {table.formulaNote}
          </p>
        </div>
      )}

      <div className="kmap-wrap">
        <table className="truth-table" style={{ maxWidth: '100%', fontSize: 13 }}>
          <thead>
            <tr>
              {table.columns.map((col) => (
                <th key={col} scope="col">
                  {col}
                </th>
              ))}
              <th scope="col">Understand</th>
            </tr>
          </thead>
          <tbody>
            {table.rows.map((row, idx) => {
              const isSelected = idx === selectedIdx;
              return (
                <tr
                  key={`${table.id}-${idx}`}
                  style={
                    isSelected
                      ? { background: 'var(--accent-soft)' }
                      : undefined
                  }
                >
                  {row.cells.map((val, cIdx) => (
                    <td key={cIdx} className="mono">
                      {val}
                    </td>
                  ))}
                  <td>
                    <button
                      type="button"
                      className={isSelected ? '' : 'secondary'}
                      style={{ padding: '4px 10px', fontSize: 12, minHeight: 30 }}
                      onClick={() => setSelectedIdx(idx)}
                    >
                      {isSelected ? 'Viewing' : 'Explain'}
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {activeRow && (
        <div
          className="notice success"
          role="status"
          style={{
            marginTop: 10,
            display: 'flex',
            gap: 14,
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
          }}
        >
          <div style={{ flex: '1 1 240px' }}>
            <p style={{ margin: 0, fontSize: 13.5 }}>
              <strong>Row #{selectedIdx + 1} Walkthrough:</strong> {activeRow.why}
            </p>
          </div>
          {activeRow.sevenSegMask && (
            <SevenSegmentGraphic
              mask={activeRow.sevenSegMask}
              digit={activeRow.cells[activeRow.cells.length - 1] ?? '?'}
            />
          )}
        </div>
      )}
    </div>
  );
}

export function FilledTruthTables({ expKey }: { expKey: string }) {
  const tables = MANUAL_TRUTH_TABLES[expKey] ?? [];
  if (tables.length === 0) return null;

  return (
    <section className="card">
      <div className="controls" style={{ justifyContent: 'space-between', marginBottom: 6 }}>
        <div>
          <p className="eyebrow">LAB MANUAL REFERENCE · FILLED TRUTH TABLES</p>
          <h2 style={{ margin: 0 }}>Truth Tables &amp; Row-by-Row Explanation</h2>
        </div>
        <span className="badge">{tables.length} table(s)</span>
      </div>
      <p style={{ marginBottom: 8 }}>
        Exact filled truth tables from the CS234AI Lab Manual. Click <strong>Explain</strong> on
        any row to inspect how the circuit produces that output.
      </p>

      {tables.map((table) => (
        <SingleManualTable key={table.id} table={table} />
      ))}
    </section>
  );
}
