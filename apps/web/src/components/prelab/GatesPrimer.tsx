import { useMemo, useState } from 'react';
import {
  evaluateGate,
  GATE_GUIDE_ITEMS,
  type GateGuideItem,
  type GateKind,
} from '../../content/labManual';

function GateSymbolSvg({
  gateKind,
  inputs,
  ic,
}: {
  gateKind: GateKind;
  inputs: string[];
  ic: string;
}) {
  const showBubble = gateKind === 'NOT' || gateKind === 'NAND' || gateKind === 'NOR';
  const showOrCurve = gateKind === 'OR' || gateKind === 'NOR' || gateKind === 'XOR';
  const showXorBar = gateKind === 'XOR';
  const count = inputs.length;
  const ys =
    count === 1
      ? [54]
      : count === 2
        ? [38, 70]
        : count === 3
          ? [32, 54, 76]
          : [28, 45, 63, 80];

  return (
    <svg
      width="290"
      height="112"
      viewBox="0 0 290 112"
      role="img"
      aria-label={`IC ${ic} ${gateKind} logic symbol`}
      style={{ maxWidth: '100%', height: 'auto', display: 'block', marginTop: 6 }}
    >
      {ys.map((y, idx) => (
        <g key={inputs[idx]}>
          <line
            x1="18"
            y1={y}
            x2={showOrCurve ? '56' : '50'}
            y2={y}
            stroke="currentColor"
            strokeWidth="2"
          />
          <text x="6" y={y + 4} fontSize="11" fontFamily="var(--font-mono)" fill="currentColor">
            {inputs[idx]}
          </text>
        </g>
      ))}

      {gateKind === 'NOT' ? (
        <polygon
          points="50,24 50,84 102,54"
          fill="var(--surface)"
          stroke="currentColor"
          strokeWidth="2"
        />
      ) : showOrCurve ? (
        <>
          {showXorBar && (
            <path
              d="M42 22 Q56 54 42 86"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
            />
          )}
          <path
            d="M50 22 Q64 54 50 86 Q88 84 108 54 Q88 24 50 22 Z"
            fill="var(--surface)"
            stroke="currentColor"
            strokeWidth="2"
          />
        </>
      ) : (
        <path
          d="M50 22 H78 A28 32 0 0 1 78 86 H50 Z"
          fill="var(--surface)"
          stroke="currentColor"
          strokeWidth="2"
        />
      )}

      {showBubble && (
        <circle
          cx={gateKind === 'NOT' ? '107' : showOrCurve ? '113' : '111'}
          cy="54"
          r="5"
          fill="var(--surface)"
          stroke="currentColor"
          strokeWidth="2"
        />
      )}

      <line
        x1={showBubble ? (showOrCurve ? '118' : gateKind === 'NOT' ? '112' : '116') : '108'}
        y1="54"
        x2="140"
        y2="54"
        stroke="currentColor"
        strokeWidth="2"
      />
      <text x="145" y="58" fontSize="12" fontFamily="var(--font-mono)" fill="currentColor">
        Y
      </text>

      <rect
        x="170"
        y="12"
        width="110"
        height="88"
        rx="6"
        fill="var(--bench-bg)"
        stroke="var(--bench-border)"
        strokeWidth="2"
      />
      <text
        x="225"
        y="50"
        textAnchor="middle"
        fill="var(--bench-text)"
        fontFamily="var(--font-mono)"
        fontSize="14"
        fontWeight="700"
      >
        IC {ic}
      </text>
      <text
        x="225"
        y="70"
        textAnchor="middle"
        fill="var(--bench-muted)"
        fontFamily="var(--font-mono)"
        fontSize="10"
      >
        Vcc: 14 · GND: 7
      </text>
    </svg>
  );
}

function buildRows(gate: GateGuideItem): Array<{ bits: number[]; output: number }> {
  const n = gate.inputs.length;
  const total = 1 << n;
  return Array.from({ length: total }, (_, idx) => {
    const bits = Array.from({ length: n }, (__, bit) => (idx >> (n - 1 - bit)) & 1);
    return { bits, output: evaluateGate(gate.gateKind, bits) };
  });
}

export function GatesPrimer() {
  const [selectedIc, setSelectedIc] = useState<string>(GATE_GUIDE_ITEMS[0].ic);
  const [bitValues, setBitValues] = useState<number[]>([0, 0, 0, 0]);

  const gate = useMemo(
    () => GATE_GUIDE_ITEMS.find((item) => item.ic === selectedIc) ?? GATE_GUIDE_ITEMS[0],
    [selectedIc],
  );
  const activeInputs = bitValues.slice(0, gate.inputs.length);
  const liveOutput = evaluateGate(gate.gateKind, activeInputs);
  const rows = useMemo(() => buildRows(gate), [gate]);

  function toggleBit(idx: number) {
    setBitValues((prev) => prev.map((v, i) => (i === idx ? (v ? 0 : 1) : v)));
  }

  return (
    <section id="section-gates" className="card">
      <div className="controls" style={{ justifyContent: 'space-between', marginBottom: 12 }}>
        <div>
          <p className="eyebrow">SECTION 1 · INTRODUCTION TO TTL LOGIC GATES</p>
          <h2 style={{ margin: 0 }}>How Each Gate Works &amp; Truth Table</h2>
        </div>
        <span className="badge neutral">{GATE_GUIDE_ITEMS.length} TTL Gate ICs</span>
      </div>

      <div className="pill-row" role="tablist" aria-label="TTL logic gates">
        {GATE_GUIDE_ITEMS.map((item) => (
          <button
            key={item.ic}
            type="button"
            role="tab"
            aria-selected={item.ic === gate.ic}
            className={`filter-pill ${item.ic === gate.ic ? 'active' : ''}`}
            onClick={() => setSelectedIc(item.ic)}
          >
            {item.shortLabel}
          </button>
        ))}
      </div>

      <div className="gate-guide-grid">
        <div className="topic-item" style={{ margin: 0 }}>
          <div className="topic-meta">
            <span className="badge">IC {gate.ic}</span>
            <span className="badge neutral">{gate.name}</span>
          </div>
          <strong style={{ marginTop: 4 }}>How it works: {gate.equation}</strong>
          <p style={{ margin: 0, fontSize: 13.5 }}>{gate.howItWorks}</p>

          <div className="bench" style={{ margin: '6px 0 0', padding: 14 }}>
            <p className="eyebrow" style={{ color: 'var(--bench-muted)', marginBottom: 8 }}>
              TEST GATE INPUTS LIVE
            </p>
            <div className="controls" style={{ justifyContent: 'space-between', gap: 10 }}>
              <div className="controls" style={{ gap: 8 }}>
                {gate.inputs.map((label, idx) => (
                  <button
                    key={label}
                    type="button"
                    className={activeInputs[idx] ? '' : 'secondary'}
                    onClick={() => toggleBit(idx)}
                  >
                    {label} = {activeInputs[idx]}
                  </button>
                ))}
              </div>
              <span
                className="badge"
                style={{
                  fontSize: 14,
                  padding: '6px 12px',
                  background: liveOutput ? 'var(--bench-high-bg)' : 'var(--surface)',
                  color: liveOutput ? 'var(--bench-high-text)' : 'var(--text)',
                }}
              >
                Y = {liveOutput}
              </span>
            </div>
          </div>
        </div>

        <div className="topic-item" style={{ margin: 0 }}>
          <strong>Logic Symbol &amp; Pinout</strong>
          <GateSymbolSvg gateKind={gate.gateKind} inputs={gate.inputs} ic={gate.ic} />
          <p className="mono" style={{ margin: '6px 0 0', fontSize: 12 }}>
            {gate.pinSummary}
          </p>
          <p style={{ margin: 0, fontSize: 12.5 }}>{gate.pinHighlights}</p>
        </div>

        <div className="topic-item" style={{ margin: 0 }}>
          <strong>Truth Table (IC {gate.ic})</strong>
          <div className="kmap-wrap" style={{ maxHeight: 260, overflowY: 'auto' }}>
            <table className="truth-table" style={{ fontSize: 13, maxWidth: '100%' }}>
              <thead>
                <tr>
                  {gate.inputs.map((inp) => (
                    <th key={inp}>{inp}</th>
                  ))}
                  <th>Y ({gate.equation})</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row, idx) => {
                  const isActiveRow = row.bits.every((b, i) => b === activeInputs[i]);
                  return (
                    <tr
                      key={idx}
                      style={
                        isActiveRow
                          ? { background: 'var(--accent-soft)', fontWeight: 700 }
                          : undefined
                      }
                    >
                      {row.bits.map((b, i) => (
                        <td key={i} className="mono">
                          {b}
                        </td>
                      ))}
                      <td className="mono">
                        <strong>{row.output}</strong>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </section>
  );
}
