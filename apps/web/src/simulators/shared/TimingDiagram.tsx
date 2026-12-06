import './shared.css';

export interface TimingSignal {
  name: string;
  /** One 0 or 1 per step of the trace. */
  values: ReadonlyArray<0 | 1>;
}

interface TimingDiagramProps {
  signals: TimingSignal[];
  /** Index of the step being shown. It is outlined so the position never relies on colour alone. */
  current: number;
  onSelect?: (step: number) => void;
  /** Draw a clock lane with one pulse per step. */
  clock?: boolean;
  caption?: string;
}

const GUTTER = 56;
const CELL = 40;
const LANE = 44;
const TOP = 24;

/**
 * Waveforms for the signals of a trace, one column per step.
 * Wide diagrams scroll sideways inside their own container.
 */
export function TimingDiagram({ signals, current, onSelect, clock = false, caption = 'Timing diagram' }: TimingDiagramProps) {
  const steps = signals.reduce((longest, s) => Math.max(longest, s.values.length), 0);
  const lanes = signals.length + (clock ? 1 : 0);
  const width = GUTTER + steps * CELL + 8;
  const height = TOP + lanes * LANE + 6;
  const laneTop = (lane: number) => TOP + lane * LANE;
  const high = (lane: number) => laneTop(lane) + 8;
  const low = (lane: number) => laneTop(lane) + LANE - 12;

  function wave(values: ReadonlyArray<0 | 1>, lane: number) {
    if (values.length === 0) return '';
    const y = (v: 0 | 1) => (v ? high(lane) : low(lane));
    let path = `M${GUTTER} ${y(values[0])} H${GUTTER + CELL}`;
    for (let k = 1; k < values.length; k += 1) {
      if (values[k] !== values[k - 1]) path += ` V${y(values[k])}`;
      path += ` H${GUTTER + (k + 1) * CELL}`;
    }
    return path;
  }

  function pulses(lane: number) {
    let path = '';
    for (let k = 0; k < steps; k += 1) {
      const x = GUTTER + k * CELL;
      path += `M${x} ${low(lane)} V${high(lane)} H${x + CELL / 2} V${low(lane)} H${x + CELL} `;
    }
    return path.trim();
  }

  const spoken = signals.map((s) => `${s.name} is ${s.values[current] ?? 0}`).join(', ');
  const rows = [...(clock ? [{ name: 'CLK' }] : []), ...signals];

  return (
    <div className="timing" data-testid="timing-diagram">
      <div className="timing-scroll">
        <svg
          width={width}
          height={height}
          viewBox={`0 0 ${width} ${height}`}
          role="img"
          aria-label={`${caption}. ${signals.length} signals over ${steps} steps. At step ${current + 1}: ${spoken}.`}
        >
          <rect className="timing-now" x={GUTTER + current * CELL} y={TOP - 4} width={CELL} height={lanes * LANE + 4} />
          {Array.from({ length: steps }, (_, k) => (
            <g key={k}>
              <line className="timing-grid" x1={GUTTER + k * CELL} x2={GUTTER + k * CELL} y1={TOP - 4} y2={height - 2} />
              <text className={k === current ? 'timing-step timing-step-now' : 'timing-step'} x={GUTTER + k * CELL + CELL / 2} y={14} textAnchor="middle">
                {k}
              </text>
              {onSelect && (
                <rect
                  className="timing-hit"
                  x={GUTTER + k * CELL}
                  y={0}
                  width={CELL}
                  height={height}
                  aria-hidden="true"
                  onClick={() => onSelect(k)}
                />
              )}
            </g>
          ))}
          {rows.map((row, lane) => (
            <text key={row.name} className="timing-name" x={GUTTER - 10} y={laneTop(lane) + LANE / 2 + 4} textAnchor="end">
              {row.name}
            </text>
          ))}
          {clock && <path className="timing-trace timing-clock" d={pulses(0)} />}
          {signals.map((s, i) => (
            <path key={s.name} className="timing-trace" d={wave(s.values, i + (clock ? 1 : 0))} />
          ))}
        </svg>
      </div>
    </div>
  );
}
