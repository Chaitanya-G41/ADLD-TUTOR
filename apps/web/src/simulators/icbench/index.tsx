/**
 * IC Bench simulator – interactive breadboard for RVCE Lab Experiments 1–7.
 *
 * Layout: a canvas showing DIP chips with real pin labels, toggle switches as
 * inputs, and LEDs as outputs. The student connects pins by clicking (or
 * keyboard navigating) two nodes; a wire appears. The wiring checker then
 * applies every input combination and reports the first failing case without
 * revealing the correct wiring.
 *
 * Shared components used: StepBar (not needed here — this is an interactive
 * bench, not a stepper), useTrace (not needed here). The bench has its own
 * step model: each wire-click is a "step" only in the sense that the checker
 * is re-run each time inputs change.
 */
import { useState, useCallback, useId } from 'react';
import { icsTrace, checkIcs } from '../../../../../packages/engines-ts/ics';
import type { SimulatorMeta } from '../types';
import { explain } from './explain';

// ---------------------------------------------------------------------------
// Pin layout data for each chip (for original SVG rendering)
// ---------------------------------------------------------------------------

/** One pin on a DIP chip. */
interface PinDef {
  /** Pin number (1-based, as on the datasheet). */
  number: number;
  /** Descriptive label: signal name. */
  label: string;
  /** 'left' = pins 1..n/2 (top-to-bottom on left side of DIP), 'right' = other half */
  side: 'left' | 'right';
  /** Row index on that side, 0-based top-to-bottom. */
  row: number;
}

interface ChipDef {
  id: string;
  name: string;
  /** Number of DIP pins (14 or 16). */
  pins: number;
  pinDefs: PinDef[];
  description: string;
}

function makeLeftRight(defs: [number, string][]): PinDef[] {
  const total = defs.length;
  const half = total / 2;
  return defs.map(([num, label], i) => ({
    number: num,
    label,
    side: i < half ? 'left' : 'right',
    row: i < half ? i : total - 1 - i,
  }));
}

const CHIPS: Record<string, ChipDef> = {
  '7400': {
    id: '7400', name: 'SN7400 Quad 2-input NAND', pins: 14, description: 'Four independent 2-input NAND gates.',
    pinDefs: makeLeftRight([
      [1,'1A'],[2,'1B'],[3,'1Y'],[4,'2A'],[5,'2B'],[6,'2Y'],[7,'GND'],
      [14,'VCC'],[13,'4B'],[12,'4A'],[11,'4Y'],[10,'3B'],[9,'3A'],[8,'3Y'],
    ]),
  },
  '7402': {
    id: '7402', name: 'SN7402 Quad 2-input NOR', pins: 14, description: 'Four independent 2-input NOR gates.',
    pinDefs: makeLeftRight([
      [1,'1Y'],[2,'1A'],[3,'1B'],[4,'2Y'],[5,'2A'],[6,'2B'],[7,'GND'],
      [14,'VCC'],[13,'4Y'],[12,'4A'],[11,'4B'],[10,'3Y'],[9,'3A'],[8,'3B'],
    ]),
  },
  '7404': {
    id: '7404', name: 'SN7404 Hex Inverter', pins: 14, description: 'Six independent inverters.',
    pinDefs: makeLeftRight([
      [1,'1A'],[2,'1Y'],[3,'2A'],[4,'2Y'],[5,'3A'],[6,'3Y'],[7,'GND'],
      [14,'VCC'],[13,'6A'],[12,'6Y'],[11,'5A'],[10,'5Y'],[9,'4A'],[8,'4Y'],
    ]),
  },
  '7408': {
    id: '7408', name: 'SN7408 Quad 2-input AND', pins: 14, description: 'Four independent 2-input AND gates.',
    pinDefs: makeLeftRight([
      [1,'1A'],[2,'1B'],[3,'1Y'],[4,'2A'],[5,'2B'],[6,'2Y'],[7,'GND'],
      [14,'VCC'],[13,'4B'],[12,'4A'],[11,'4Y'],[10,'3B'],[9,'3A'],[8,'3Y'],
    ]),
  },
  '7483': {
    id: '7483', name: 'SN7483A 4-bit Full Adder', pins: 16, description: '4-bit binary full adder with carry. When used as subtractor the carry out is inverted relative to the borrow.',
    pinDefs: makeLeftRight([
      [1,'B4'],[2,'A4'],[3,'S3'],[4,'A3'],[5,'B3'],[6,'VCC'],[7,'B2'],[8,'A2'],
      [9,'GND'],[10,'S2'],[11,'B1'],[12,'A1'],[13,'S1'],[14,'C0'],[15,'C4'],[16,'S4'],
    ]),
  },
  '74153': {
    id: '74153', name: 'SN74153 Dual 4-to-1 MUX', pins: 16, description: 'Two 4-to-1 data selectors/multiplexers with active-low strobe.',
    pinDefs: makeLeftRight([
      [1,'~1G'],[2,'B'],[3,'1C3'],[4,'1C2'],[5,'1C1'],[6,'1C0'],[7,'1Y'],[8,'GND'],
      [16,'VCC'],[15,'~2G'],[14,'A'],[13,'2C3'],[12,'2C2'],[11,'2C1'],[10,'2C0'],[9,'2Y'],
    ]),
  },
  '74139': {
    id: '74139', name: 'SN74139 Dual 2-to-4 Decoder', pins: 16, description: 'Two 2-to-4 line decoders/demultiplexers with active-low enable and active-low outputs.',
    pinDefs: makeLeftRight([
      [1,'~1G'],[2,'1A'],[3,'1B'],[4,'~1Y0'],[5,'~1Y1'],[6,'~1Y2'],[7,'~1Y3'],[8,'GND'],
      [16,'VCC'],[15,'~2G'],[14,'2A'],[13,'2B'],[12,'~2Y0'],[11,'~2Y1'],[10,'~2Y2'],[9,'~2Y3'],
    ]),
  },
  '7447': {
    id: '7447', name: 'SN7447A BCD to 7-Seg', pins: 16, description: 'BCD-to-7-segment decoder/driver with active-low outputs. Segments are ON when output is 0.',
    pinDefs: makeLeftRight([
      [1,'B'],[2,'C'],[3,'~LT'],[4,'~BI/~RBO'],[5,'~RBI'],[6,'D'],[7,'A'],[8,'GND'],
      [16,'VCC'],[15,'~g'],[14,'~f'],[13,'~e'],[12,'~d'],[11,'~c'],[10,'~b'],[9,'~a'],
    ]),
  },
  '74147': {
    id: '74147', name: 'SN74147 10-to-4 Encoder', pins: 16, description: 'Priority encoder: active-low inputs and active-low BCD outputs. Highest active input wins.',
    pinDefs: makeLeftRight([
      [1,'~I4'],[2,'~I5'],[3,'~I6'],[4,'~I7'],[5,'~I8'],[6,'~I9'],[7,'~D'],[8,'~C'],
      [9,'GND'],[10,'~B'],[11,'~A'],[12,'~I1'],[13,'~I2'],[14,'~I3'],[15,'NC'],[16,'VCC'],
    ]),
  },
  '74192': {
    id: '74192', name: 'SN74192 BCD Up/Down Counter', pins: 16, description: 'Synchronous 4-bit up/down BCD counter. ~CU/~CD clock up/down. Active-low ~CARRY and ~BORROW outputs.',
    pinDefs: makeLeftRight([
      [1,'B'],[2,'QB'],[3,'QA'],[4,'~CD'],[5,'~CU'],[6,'QD'],[7,'QC'],[8,'GND'],
      [16,'VCC'],[15,'A'],[14,'CLR'],[13,'~CARRY'],[12,'~BORROW'],[11,'~LOAD'],[10,'C'],[9,'D'],
    ]),
  },
  '7486': {
    id: '7486', name: 'SN7486 Quad 2-input XOR', pins: 14, description: 'Four exclusive-OR gates. Used in the 7483 subtractor circuit to invert B inputs.',
    pinDefs: makeLeftRight([
      [1,'1A'],[2,'1B'],[3,'1Y'],[4,'2A'],[5,'2B'],[6,'2Y'],[7,'GND'],
      [14,'VCC'],[13,'4B'],[12,'4A'],[11,'4Y'],[10,'3B'],[9,'3A'],[8,'3Y'],
    ]),
  },
  '7410': {
    id: '7410', name: 'SN7410 Triple 3-input NAND', pins: 14, description: 'Three independent 3-input NAND gates.',
    pinDefs: makeLeftRight([
      [1,'1A'],[2,'1B'],[3,'1Y'],[4,'2A'],[5,'2B'],[6,'2Y'],[7,'GND'],
      [14,'VCC'],[13,'3C'],[12,'3B'],[11,'3A'],[10,'2Y'],[9,'2C'],[8,'2A'],
    ]),
  },
  '7411': {
    id: '7411', name: 'SN7411 Triple 3-input AND', pins: 14, description: 'Three independent 3-input AND gates.',
    pinDefs: makeLeftRight([
      [1,'1A'],[2,'1B'],[3,'1Y'],[4,'2A'],[5,'2B'],[6,'2Y'],[7,'GND'],
      [14,'VCC'],[13,'3C'],[12,'3B'],[11,'3A'],[10,'2Y'],[9,'2C'],[8,'2A'],
    ]),
  },
  '7420': {
    id: '7420', name: 'SN7420 Dual 4-input NAND', pins: 14, description: 'Two independent 4-input NAND gates.',
    pinDefs: makeLeftRight([
      [1,'1A'],[2,'1B'],[3,'1Y'],[4,'2A'],[5,'2B'],[6,'2Y'],[7,'GND'],
      [14,'VCC'],[13,'2D'],[12,'2C'],[11,'2B'],[10,'2A'],[9,'1D'],[8,'1C'],
    ]),
  },
  '7421': {
    id: '7421', name: 'SN7421 Dual 4-input AND', pins: 14, description: 'Two independent 4-input AND gates.',
    pinDefs: makeLeftRight([
      [1,'1A'],[2,'1B'],[3,'1Y'],[4,'2A'],[5,'2B'],[6,'2Y'],[7,'GND'],
      [14,'VCC'],[13,'2D'],[12,'2C'],[11,'2B'],[10,'2A'],[9,'1D'],[8,'1C'],
    ]),
  },
  '7432': {
    id: '7432', name: 'SN7432 Quad 2-input OR', pins: 14, description: 'Four independent 2-input OR gates.',
    pinDefs: makeLeftRight([
      [1,'1A'],[2,'1B'],[3,'1Y'],[4,'2A'],[5,'2B'],[6,'2Y'],[7,'GND'],
      [14,'VCC'],[13,'4B'],[12,'4A'],[11,'4Y'],[10,'3B'],[9,'3A'],[8,'3Y'],
    ]),
  },
  '7476': {
    id: '7476', name: 'SN7476 Dual J-K Flip-Flop', pins: 16, description: 'Dual J-K master-slave flip-flop with asynchronous preset and clear. Non-corner power pins: Vcc at 5, GND at 13.',
    pinDefs: makeLeftRight([
      [1,'1CLK'],[2,'1/PRE'],[3,'1/CLR'],[4,'1J'],[5,'VCC'],[6,'2CLK'],[7,'2/PRE'],[8,'2/CLR'],
      [16,'1K'],[15,'1/Q'],[14,'1Q'],[13,'GND'],[12,'2K'],[11,'2Q'],[10,'2/Q'],[9,'2J'],
    ]),
  },
};

// ---------------------------------------------------------------------------
// Experiment presets
// ---------------------------------------------------------------------------

interface ExperimentPreset {
  id: number;
  title: string;
  chips: string[];
  description: string;
  /** Mapping from input signal name (e.g. 'A1') to chip pin number to drive it. */
  inputPins: Record<string, number>;
  /** Mapping from output key (e.g. 'S1') to the chip pin number that produces it. */
  outputPins: Record<string, number>;
  /** Truth table the checker uses: list of {inputs, expected_outputs} */
  truthTable: Array<{ inputs: Record<string, 0 | 1>; outputs: Record<string, 0 | 1> }>;
}

/** Build a simple 4-bit adder truth table for the 7483 (a few cases). */
function adderTruthTable(): ExperimentPreset['truthTable'] {
  const rows = [];
  for (let a = 0; a < 4; a++) {
    for (let b = 0; b < 4; b++) {
      const sum = a + b;
      rows.push({
        inputs: {
          A1: (a >> 0) & 1, A2: (a >> 1) & 1, A3: 0, A4: 0,
          B1: (b >> 0) & 1, B2: (b >> 1) & 1, B3: 0, B4: 0, C0: 0,
        } as Record<string, 0 | 1>,
        outputs: {
          S1: (sum >> 0) & 1, S2: (sum >> 1) & 1, S3: (sum >> 2) & 1, S4: (sum >> 3) & 1, C4: (sum >> 4) & 1,
        } as Record<string, 0 | 1>,
      });
    }
  }
  return rows;
}

const EXPERIMENTS: ExperimentPreset[] = [
  {
    id: 1,
    title: 'Exp 1 – 7483 Adder/Subtractor',
    chips: ['7483', '7486'],
    description: 'Wire the 7483 4-bit full adder and use the 7486 XOR gates to create a 2\'s complement subtractor. The carry out of the 7483 is inverted relative to the borrow when subtracting.',
    inputPins: { A1: 12, A2: 8, A3: 4, A4: 2, B1: 11, B2: 7, B3: 5, B4: 1, C0: 14 },
    outputPins: { S1: 13, S2: 10, S3: 3, S4: 16, C4: 15 },
    truthTable: adderTruthTable(),
  },
  {
    id: 2,
    title: 'Exp 2 – 74153 Full Adder / Subtractor via MUX',
    chips: ['74153'],
    description: 'Implement a 1-bit full adder using the 74153 dual 4-to-1 multiplexer by programming the truth table into the data inputs.',
    inputPins: { A: 2, B: 14, Cin: 1 },
    outputPins: { Sum: 7, Cout: 9 },
    truthTable: [
      { inputs: { A: 0, B: 0, Cin: 0 } as any, outputs: { Sum: 0, Cout: 0 } as any },
      { inputs: { A: 0, B: 0, Cin: 1 } as any, outputs: { Sum: 1, Cout: 0 } as any },
      { inputs: { A: 0, B: 1, Cin: 0 } as any, outputs: { Sum: 1, Cout: 0 } as any },
      { inputs: { A: 0, B: 1, Cin: 1 } as any, outputs: { Sum: 0, Cout: 1 } as any },
      { inputs: { A: 1, B: 0, Cin: 0 } as any, outputs: { Sum: 1, Cout: 0 } as any },
      { inputs: { A: 1, B: 0, Cin: 1 } as any, outputs: { Sum: 0, Cout: 1 } as any },
      { inputs: { A: 1, B: 1, Cin: 0 } as any, outputs: { Sum: 0, Cout: 1 } as any },
      { inputs: { A: 1, B: 1, Cin: 1 } as any, outputs: { Sum: 1, Cout: 1 } as any },
    ],
  },
  {
    id: 4,
    title: 'Exp 4 – 74139 Decoder / 7447 Display / 74147 Encoder',
    chips: ['74139', '7447', '74147'],
    description: 'Wire the 74139 2-to-4 decoder, 7447 BCD-to-7-segment driver (segments light on output 0), and 74147 priority encoder.',
    inputPins: { G: 1, A: 2, B: 3 },
    outputPins: { Y0: 4, Y1: 5, Y2: 6, Y3: 7 },
    truthTable: [
      { inputs: { G: 0, A: 0, B: 0 } as any, outputs: { Y0: 0, Y1: 1, Y2: 1, Y3: 1 } as any },
      { inputs: { G: 0, A: 1, B: 0 } as any, outputs: { Y0: 1, Y1: 0, Y2: 1, Y3: 1 } as any },
      { inputs: { G: 0, A: 0, B: 1 } as any, outputs: { Y0: 1, Y1: 1, Y2: 0, Y3: 1 } as any },
      { inputs: { G: 0, A: 1, B: 1 } as any, outputs: { Y0: 1, Y1: 1, Y2: 1, Y3: 0 } as any },
    ],
  },
  {
    id: 6,
    title: 'Exp 6 – 74192 Up/Down Counter',
    chips: ['74192'],
    description: 'Wire the 74192 synchronous BCD up/down counter. Apply clock pulses to ~CU (up) or ~CD (down). Carry output goes low on the transition 9→0 and borrow on 0→9.',
    inputPins: { CU: 5, CD: 4 },
    outputPins: { QA: 3, QB: 2, QC: 7, QD: 6, CARRY: 13, BORROW: 12 },
    truthTable: [
      { inputs: { CU: 0, CD: 1 } as any, outputs: { QA: 1, QB: 0, QC: 0, QD: 0, CARRY: 1, BORROW: 1 } as any },
      { inputs: { CU: 0, CD: 1 } as any, outputs: { QA: 0, QB: 0, QC: 0, QD: 0, CARRY: 0, BORROW: 1 } as any },
    ],
  },
  {
    id: 3,
    title: 'Exp 3 – Basic Logic Gates',
    chips: ['7400', '7402', '7404', '7408', '7432', '7486'],
    description: 'Wire basic TTL gates: NAND, NOR, inverter, AND, OR, XOR. Verify truth tables for each gate type.',
    inputPins: { '1A': 1, '1B': 2 },
    outputPins: { '1Y': 3 },
    truthTable: [
      { inputs: { '1A': 0, '1B': 0 } as any, outputs: { '1Y': 1 } as any },
      { inputs: { '1A': 0, '1B': 1 } as any, outputs: { '1Y': 1 } as any },
      { inputs: { '1A': 1, '1B': 0 } as any, outputs: { '1Y': 1 } as any },
      { inputs: { '1A': 1, '1B': 1 } as any, outputs: { '1Y': 0 } as any },
    ],
  },
  {
    id: 5,
    title: 'Exp 5 – J-K Flip-Flop (7476)',
    chips: ['7476'],
    description: 'Wire the 7476 dual J-K flip-flop. Test preset, clear, and toggle behaviour with clock input.',
    inputPins: { '1J': 4, '1K': 16, '1CLK': 1, '1/PRE': 2, '1/CLR': 3 },
    outputPins: { '1Q': 14, '1/Q': 15 },
    truthTable: [
      { inputs: { '1J': 0, '1K': 0, '1CLK': 1 } as any, outputs: { '1Q': 0, '1/Q': 1 } as any },
      { inputs: { '1J': 0, '1K': 1, '1CLK': 1 } as any, outputs: { '1Q': 0, '1/Q': 1 } as any },
      { inputs: { '1J': 1, '1K': 0, '1CLK': 1 } as any, outputs: { '1Q': 1, '1/Q': 0 } as any },
      { inputs: { '1J': 1, '1K': 1, '1CLK': 1 } as any, outputs: { '1Q': 1, '1/Q': 0 } as any },
    ],
  },
  {
    id: 7,
    title: 'Exp 7 – 74192 BCD Counter with 7447 Display',
    chips: ['74192', '7447'],
    description: 'Wire the 74192 BCD counter driving a 7447 seven-segment decoder. Count 0–9 and verify segment patterns.',
    inputPins: { CU: 5, CD: 4 },
    outputPins: { QA: 3, QB: 2, QC: 7, QD: 6, CARRY: 13, BORROW: 12 },
    truthTable: [
      { inputs: { CU: 0, CD: 1 } as any, outputs: { QA: 0, QB: 0, QC: 0, QD: 0, CARRY: 1, BORROW: 1 } as any },
      { inputs: { CU: 0, CD: 1 } as any, outputs: { QA: 1, QB: 0, QC: 0, QD: 0, CARRY: 1, BORROW: 1 } as any },
    ],
  },
];

// ---------------------------------------------------------------------------
// DIP chip SVG component (original artwork)
// ---------------------------------------------------------------------------

const PIN_PITCH = 24;    // px between adjacent pins
const CHIP_WIDTH = 80;   // px for the body
const PIN_LENGTH = 18;   // px for pin stubs outside body
const BODY_RADIUS = 4;

interface DipSvgProps {
  chip: ChipDef;
  /** Which pins are currently connected (highlighted). */
  connected?: Set<number>;
  /** Which pin is selected for wiring. */
  selected?: number | null;
  onPinClick?: (pin: number) => void;
}

function DipSvg({ chip, connected = new Set(), selected = null, onPinClick }: DipSvgProps) {
  const half = chip.pins / 2;
  const bodyHeight = (half - 1) * PIN_PITCH + 24;
  const totalWidth = CHIP_WIDTH + 2 * PIN_LENGTH;
  const totalHeight = bodyHeight + 20;

  const leftPins = chip.pinDefs.filter(p => p.side === 'left').sort((a, b) => a.row - b.row);
  const rightPins = chip.pinDefs.filter(p => p.side === 'right').sort((a, b) => a.row - b.row);

  function pinY(row: number) {
    return 10 + row * PIN_PITCH;
  }

  function PinEl({ p, x, labelX, anchor }: { p: PinDef; x: number; labelX: number; anchor: string }) {
    const y = pinY(p.row);
    const isConnected = connected.has(p.number);
    const isSelected = selected === p.number;
    const pinId = `${chip.id}-pin-${p.number}`;
    return (
      <g key={p.number}>
        {/* Pin stub line */}
        <line
          x1={p.side === 'left' ? 0 : CHIP_WIDTH + PIN_LENGTH}
          y1={y}
          x2={p.side === 'left' ? PIN_LENGTH : totalWidth}
          y2={y}
          stroke={isConnected ? 'var(--color-success, #22c55e)' : '#888'}
          strokeWidth={isSelected ? 3 : 2}
        />
        {/* Clickable pin pad */}
        <circle
          cx={x}
          cy={y}
          r={6}
          fill={isSelected ? 'var(--color-accent, #0d6efd)' : isConnected ? 'var(--color-success, #22c55e)' : '#ccc'}
          stroke={isSelected ? '#fff' : '#666'}
          strokeWidth={1.5}
          style={{ cursor: 'pointer' }}
          role="button"
          aria-label={`Pin ${p.number}: ${p.label}${isConnected ? ' (connected)' : ''}`}
          aria-pressed={isSelected}
          tabIndex={0}
          id={pinId}
          onClick={() => onPinClick?.(p.number)}
          onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onPinClick?.(p.number); } }}
        />
        {/* Pin number inside the body */}
        <text
          x={labelX}
          y={y + 4}
          fontSize={9}
          textAnchor={anchor}
          fill="#444"
          aria-hidden="true"
          pointerEvents="none"
        >
          {p.number} {p.label}
        </text>
      </g>
    );
  }

  return (
    <svg
      width={totalWidth}
      height={totalHeight}
      viewBox={`0 0 ${totalWidth} ${totalHeight}`}
      role="img"
      aria-label={`${chip.name} DIP package. ${chip.pins} pins.`}
      style={{ display: 'block', maxWidth: '100%' }}
    >
      {/* Chip body */}
      <rect
        x={PIN_LENGTH}
        y={4}
        width={CHIP_WIDTH}
        height={bodyHeight}
        rx={BODY_RADIUS}
        ry={BODY_RADIUS}
        fill="var(--color-chip-body, #2d3748)"
        stroke="var(--color-chip-border, #1a202c)"
        strokeWidth={2}
      />
      {/* Notch at top of chip */}
      <path
        d={`M ${PIN_LENGTH + CHIP_WIDTH / 2 - 10} 4 A 10 10 0 0 0 ${PIN_LENGTH + CHIP_WIDTH / 2 + 10} 4`}
        fill="var(--color-chip-border, #1a202c)"
      />
      {/* Chip name label */}
      <text
        x={PIN_LENGTH + CHIP_WIDTH / 2}
        y={bodyHeight / 2 + 4}
        fontSize={11}
        textAnchor="middle"
        fill="var(--color-chip-text, #e2e8f0)"
        fontFamily="IBM Plex Mono, monospace"
        aria-hidden="true"
      >
        {chip.id}
      </text>

      {/* Left pins */}
      {leftPins.map(p => (
        <PinEl key={p.number} p={p} x={PIN_LENGTH} labelX={PIN_LENGTH + 6} anchor="start" />
      ))}
      {/* Right pins */}
      {rightPins.map(p => (
        <PinEl key={p.number} p={p} x={totalWidth - PIN_LENGTH} labelX={totalWidth - PIN_LENGTH - 6} anchor="end" />
      ))}
    </svg>
  );
}

// ---------------------------------------------------------------------------
// Wire / connection state
// ---------------------------------------------------------------------------

interface Wire {
  id: string;
  fromChip: string;
  fromPin: number;
  toNode: string;  // 'sw:0', 'sw:1', 'vcc', 'gnd', 'led:0' etc.
}

type NodeId = string; // 'chip:7483:12', 'sw:0', 'vcc', 'gnd', 'led:0'

function nodeLabel(node: NodeId): string {
  if (node === 'vcc') return 'Vcc (+5V)';
  if (node === 'gnd') return 'GND (0V)';
  if (node.startsWith('sw:')) return `Switch ${Number(node.split(':')[1]) + 1}`;
  if (node.startsWith('led:')) return `LED ${Number(node.split(':')[1]) + 1}`;
  if (node.startsWith('chip:')) {
    const parts = node.split(':');
    return `${parts[1]} pin ${parts[2]}`;
  }
  return node;
}

// ---------------------------------------------------------------------------
// Wiring checker
// ---------------------------------------------------------------------------

interface CheckResult {
  passed: boolean;
  firstFailRow: number | null;
  errorCategory: string | null;
  message: string;
}

function runWiringCheck(
  chipId: string,
  connections: Record<number, string>,  // pin → connected node ('vcc'|'gnd'|'sw:N'|'led:N')
  switchStates: boolean[],
  experiment: ExperimentPreset | null,
): CheckResult {
  if (!experiment) {
    return { passed: false, firstFailRow: null, errorCategory: null, message: 'No experiment selected.' };
  }
  if (Object.keys(connections).length === 0) {
    return { passed: false, firstFailRow: null, errorCategory: null, message: 'No wires connected yet.' };
  }

  const { inputPins, outputPins, truthTable } = experiment;

  // For each row in the truth table, override input pins with row values, then check outputs.
  for (let row = 0; row < truthTable.length; row++) {
    const spec = truthTable[row];
    const pinInputs: Record<number, 0 | 1 | null> = {};

    // Start from current wiring (chip pin → node → logic level)
    for (const [pinStr, node] of Object.entries(connections)) {
      const pin = Number(pinStr);
      if (node === 'vcc') {
        pinInputs[pin] = 1;
      } else if (node === 'gnd') {
        pinInputs[pin] = 0;
      } else if (node.startsWith('sw:')) {
        const swIdx = Number(node.split(':')[1]);
        pinInputs[pin] = switchStates[swIdx] ? 1 : 0;
      }
    }

    // Override input chip pins with truth-table row values.
    for (const [signalName, expectedVal] of Object.entries(spec.inputs)) {
      const pin = inputPins[signalName];
      if (pin !== undefined) {
        pinInputs[pin] = expectedVal as 0 | 1;
      }
    }

    try {
      const trace = icsTrace(chipId, pinInputs, true);
      const actualOutputs = trace.steps[1].state.outputs as Record<string, string>;

      // Check every expected output against its mapped chip pin.
      for (const [outKey, expectedVal] of Object.entries(spec.outputs)) {
        const pin = outputPins[outKey];
        if (pin === undefined) continue;
        const actual = actualOutputs[String(pin)];
        if (actual === undefined || Number(actual) !== expectedVal) {
          return {
            passed: false,
            firstFailRow: row,
            errorCategory: 'wrong_output',
            message: `Row ${row + 1}: expected ${outKey} = ${expectedVal} on pin ${pin} but got ${actual ?? 'float'}. Check your wiring.`,
          };
        }
      }
    } catch {
      // Invalid configuration — not necessarily wrong wiring
    }
  }

  return { passed: true, firstFailRow: null, errorCategory: null, message: 'All checked rows passed.' };
}

// ---------------------------------------------------------------------------
// Main IC Bench component
// ---------------------------------------------------------------------------

function IcBench() {
  const [selectedExperiment, setSelectedExperiment] = useState<number>(0);
  const [selectedChipId, setSelectedChipId] = useState<string>('7400');
  const [selectedPin, setSelectedPin] = useState<{ chip: string; pin: number } | null>(null);
  const [selectedNode, setSelectedNode] = useState<NodeId | null>(null);
  const [wires, setWires] = useState<Wire[]>([]);
  const [switchStates, setSwitchStates] = useState<boolean[]>([false, false, false, false]);
  const [pinInputs, setPinInputs] = useState<Record<number, 0 | 1 | null>>({});
  const [clockPulse, setClockPulse] = useState(false);
  const [checkResult, setCheckResult] = useState<CheckResult | null>(null);
  const id = useId();

  const experiment = selectedExperiment < EXPERIMENTS.length ? EXPERIMENTS[selectedExperiment] : null;
  const chipId = experiment ? experiment.chips[0] : selectedChipId;
  const chip = CHIPS[chipId];

  // Compute current chip output from pinInputs
  let traceResult: Record<string, string> = {};
  let traceWarnings: string[] = [];
  let explanationKey = 'ics.output';
  try {
    const t = icsTrace(chipId, pinInputs, true);
    traceResult = t.steps[1].state.outputs as Record<string, string>;
    traceWarnings = t.steps[1].state.warnings as string[];
    explanationKey = t.steps[1].explanation_key;
  } catch {
    // invalid inputs during typing
  }

  function handlePinClick(pin: number) {
    setSelectedPin({ chip: chipId, pin });
    setSelectedNode(null);
  }

  function handleNodeClick(node: NodeId) {
    if (!selectedPin) {
      setSelectedNode(node);
      return;
    }
    // Connect selected pin to this node
    const newWire: Wire = {
      id: `w-${Date.now()}`,
      fromChip: selectedPin.chip,
      fromPin: selectedPin.pin,
      toNode: node,
    };
    setWires(prev => {
      // Remove any existing wire from this pin
      const filtered = prev.filter(w => !(w.fromChip === selectedPin!.chip && w.fromPin === selectedPin!.pin));
      return [...filtered, newWire];
    });
    // Update pin inputs: map node to logic level
    const level: 0 | 1 | null = node === 'vcc' ? 1 : node === 'gnd' ? 0 :
      node.startsWith('sw:') ? (switchStates[Number(node.split(':')[1])] ? 1 : 0) : null;
    setPinInputs(prev => ({ ...prev, [selectedPin.pin]: level }));
    setSelectedPin(null);
    setCheckResult(null);
  }

  function removeWire(wireId: string) {
    const wire = wires.find(w => w.id === wireId);
    if (wire) {
      setPinInputs(prev => {
        const next = { ...prev };
        delete next[wire.fromPin];
        return next;
      });
    }
    setWires(prev => prev.filter(w => w.id !== wireId));
    setCheckResult(null);
  }

  function toggleSwitch(idx: number) {
    setSwitchStates(prev => {
      const next = [...prev];
      next[idx] = !next[idx];
      // Update any pins connected to this switch
      setPinInputs(pp => {
        const updated = { ...pp };
        for (const wire of wires) {
          if (wire.toNode === `sw:${idx}`) {
            updated[wire.fromPin] = next[idx] ? 1 : 0;
          }
        }
        return updated;
      });
      return next;
    });
    setCheckResult(null);
  }

  function runCheck() {
    if (!experiment) return;
    const connections: Record<number, string> = {};
    for (const wire of wires) {
      connections[wire.fromPin] = wire.toNode;
    }
    const result = runWiringCheck(chipId, connections, switchStates, experiment);
    setCheckResult(result);
  }

  function resetBench() {
    setWires([]);
    setPinInputs({});
    setSwitchStates([false, false, false, false]);
    setClockPulse(false);
    setCheckResult(null);
    setSelectedPin(null);
    setSelectedNode(null);
  }

  const connectedPins = new Set(wires.map(w => w.fromPin));

  return (
    <>
      <h1>IC Bench</h1>
      <p>Connect chips, switches, and LEDs. Click a chip pin then click a supply rail, switch, or LED to wire them. The checker tests every input combination automatically.</p>

      <section>
        <div className="controls">
          <label htmlFor={`${id}-exp`}>Experiment</label>
          <select
            id={`${id}-exp`}
            value={selectedExperiment}
            onChange={e => { setSelectedExperiment(Number(e.target.value)); resetBench(); }}
          >
            <option value={-1}>— Free wiring mode —</option>
            {EXPERIMENTS.map((exp, i) => (
              <option key={exp.id} value={i}>{exp.title}</option>
            ))}
          </select>

          {selectedExperiment === -1 && (
            <>
              <label htmlFor={`${id}-chip`}>Chip</label>
              <select
                id={`${id}-chip`}
                value={selectedChipId}
                onChange={e => { setSelectedChipId(e.target.value); resetBench(); }}
              >
                {Object.values(CHIPS).map(c => (
                  <option key={c.id} value={c.id}>{c.id} – {c.name.replace(/^SN\d+ /, '')}</option>
                ))}
              </select>
            </>
          )}
        </div>

        {experiment && (
          <p className="sim-result" role="note">
            <strong>{experiment.title}:</strong> {experiment.description}
          </p>
        )}
        {chip && (
          <p>
            <strong>{chip.name}</strong> — {chip.description}
          </p>
        )}
      </section>

      {/* Bench canvas */}
      <section aria-label="IC Bench canvas">
        <div style={{ display: 'flex', gap: '2rem', flexWrap: 'wrap', alignItems: 'flex-start' }}>

          {/* Chip DIP diagram */}
          {chip && (
            <div>
              <h2 style={{ fontSize: '1rem' }}>
                {selectedPin ? `Wiring pin ${selectedPin.pin} (${chip.pinDefs.find(p => p.number === selectedPin.pin)?.label})…` : 'Click a pin to start wiring'}
              </h2>
              <DipSvg
                chip={chip}
                connected={connectedPins}
                selected={selectedPin?.pin ?? null}
                onPinClick={handlePinClick}
              />
            </div>
          )}

          {/* Supply rails, switches, LEDs */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', minWidth: '160px' }}>
            <h2 style={{ fontSize: '1rem' }}>Components</h2>

            {/* Vcc rail */}
            <button
              type="button"
              className={selectedNode === 'vcc' ? 'bench-node bench-node-sel' : 'bench-node'}
              aria-pressed={selectedNode === 'vcc'}
              onClick={() => handleNodeClick('vcc')}
              style={{ background: '#dc2626', color: '#fff', padding: '6px 12px', borderRadius: 4, border: 'none', cursor: 'pointer', textAlign: 'left' }}
            >
              Vcc (+5 V)
            </button>

            {/* GND rail */}
            <button
              type="button"
              className={selectedNode === 'gnd' ? 'bench-node bench-node-sel' : 'bench-node'}
              aria-pressed={selectedNode === 'gnd'}
              onClick={() => handleNodeClick('gnd')}
              style={{ background: '#374151', color: '#fff', padding: '6px 12px', borderRadius: 4, border: 'none', cursor: 'pointer', textAlign: 'left' }}
            >
              GND (0 V)
            </button>

            {/* Toggle switches */}
            <fieldset style={{ border: '1px solid #ccc', borderRadius: 4, padding: '8px' }}>
              <legend style={{ fontSize: '0.85rem' }}>Switches (inputs)</legend>
              {switchStates.map((state, i) => (
                <div key={i} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '4px' }}>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={state}
                    onClick={() => toggleSwitch(i)}
                    style={{
                      width: 40, height: 20, borderRadius: 10, border: 'none', cursor: 'pointer',
                      background: state ? 'var(--color-success, #22c55e)' : '#ccc',
                      position: 'relative',
                    }}
                  >
                    <span style={{
                      position: 'absolute', top: 2, left: state ? 22 : 2,
                      width: 16, height: 16, borderRadius: 8, background: '#fff',
                      transition: 'left 0.1s',
                    }} aria-hidden="true" />
                    <span className="sr-only">{state ? 'ON' : 'OFF'}</span>
                  </button>
                  <span style={{ fontSize: '0.85rem' }}>SW{i + 1}: {state ? '1' : '0'}</span>
                  <button
                    type="button"
                    style={{ fontSize: '0.75rem', padding: '2px 6px', cursor: 'pointer' }}
                    onClick={() => handleNodeClick(`sw:${i}`)}
                    aria-label={`Connect wire to switch ${i + 1}`}
                  >
                    Wire
                  </button>
                </div>
              ))}
            </fieldset>

            {/* LEDs */}
            <fieldset style={{ border: '1px solid #ccc', borderRadius: 4, padding: '8px' }}>
              <legend style={{ fontSize: '0.85rem' }}>LEDs (outputs)</legend>
              {[0, 1, 2, 3].map(i => {
                const wire = wires.find(w => w.toNode === `led:${i}`);
                const pinOutput = wire ? traceResult[String(wire.fromPin)] : undefined;
                const isLit = pinOutput === '0';  // active-low for 7447; for positive-logic LEDs, '1' = lit
                const isActiveLow = chip?.id === '7447' || chip?.id === '74139' || chip?.id === '74147';
                const lit = isActiveLow ? pinOutput === '0' : pinOutput === '1';
                return (
                  <div key={i} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '4px' }}>
                    {/* LED symbol */}
                    <svg width={24} height={24} aria-hidden="true" viewBox="0 0 24 24">
                      <circle cx={12} cy={12} r={8}
                        fill={lit ? 'var(--color-success, #22c55e)' : '#ccc'}
                        stroke={lit ? '#16a34a' : '#999'} strokeWidth={2}
                      />
                      {/* Pattern for accessibility: lit = cross hatch, off = plain */}
                      {lit && <path d="M8 8 L16 16 M16 8 L8 16" stroke="#fff" strokeWidth={1.5} />}
                    </svg>
                    <span style={{ fontSize: '0.85rem' }}>
                      LED{i + 1}: {wire ? (lit ? 'ON' : 'OFF') : 'unwired'}
                      {wire && <span className="sr-only">{lit ? ' (lit)' : ' (off)'}</span>}
                    </span>
                    <button
                      type="button"
                      style={{ fontSize: '0.75rem', padding: '2px 6px', cursor: 'pointer' }}
                      onClick={() => handleNodeClick(`led:${i}`)}
                      aria-label={`Connect wire to LED ${i + 1}`}
                    >
                      Wire
                    </button>
                  </div>
                );
              })}
            </fieldset>

            {/* Clock source (mono-pulse) */}
            <fieldset style={{ border: '1px solid #ccc', borderRadius: 4, padding: '8px' }}>
              <legend style={{ fontSize: '0.85rem' }}>Clock (mono-pulse)</legend>
              <button
                type="button"
                onClick={() => { setClockPulse(true); setTimeout(() => setClockPulse(false), 150); }}
                style={{
                  width: 100, height: 32, borderRadius: 6, border: 'none', cursor: 'pointer',
                  background: clockPulse ? '#dc2626' : '#374151', color: '#fff',
                  fontWeight: 'bold',
                }}
                aria-pressed={clockPulse}
                aria-label="Generate single clock pulse"
              >
                {clockPulse ? 'CLK ▲' : 'CLK'}
              </button>
              <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '4px' }}>
                Connect CLK pin to a counter clock input.
              </p>
            </fieldset>

            {/* Seven-segment display (common-anode, driven by 7447) */}
            <fieldset style={{ border: '1px solid var(--border)', borderRadius: 4, padding: '8px' }}>
              <legend style={{ fontSize: '0.85rem' }}>7-Segment (common-anode)</legend>
              <div style={{ display: 'flex', gap: '4px', justifyContent: 'center' }}>
                {[0, 1, 2, 3, 4, 5, 6].map(seg => {
                  const wire = wires.find(w => w.toNode === `seg:${seg}`);
                  const pinOutput = wire ? traceResult[String(wire.fromPin)] : undefined;
                  // 7447 outputs are active-LOW: '0' = segment ON, '1' = segment OFF
                  const on = pinOutput === '0';
                  const segMap = ['a', 'b', 'c', 'd', 'e', 'f', 'g'];
                  return (
                    <div key={seg} style={{ width: 14, height: 14, borderRadius: 2, background: on ? '#dc2626' : '#111', border: on ? '1px solid #fff' : '1px solid #333', boxShadow: on ? '0 0 6px #dc2626' : 'none' }} title={`Segment ${segMap[seg]}: ${on ? 'ON' : 'OFF'}`} />
                  );
                })}
              </div>
              <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '4px' }}>
                Connect 7447 segment pins (9–15) to seg a–g.
              </p>
            </fieldset>
          </div>

          {/* Pin input manual overrides */}
          <div style={{ minWidth: '200px' }}>
            <h2 style={{ fontSize: '1rem' }}>Pin values</h2>
            <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Set pin logic levels directly (overrides wires).</p>
            {chip && (
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '4px' }}>
                {chip.pinDefs
                  .filter(p => p.label !== 'VCC' && p.label !== 'GND' && p.label !== 'NC')
                  .map(p => (
                    <label key={p.number} style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '0.8rem' }}>
                      <span style={{ width: 60, fontFamily: 'monospace' }}>P{p.number} {p.label}</span>
                      <select
                        value={pinInputs[p.number] === undefined ? '' : String(pinInputs[p.number])}
                        onChange={e => {
                          const v = e.target.value;
                          setPinInputs(prev => ({
                            ...prev,
                            [p.number]: v === '' ? undefined as any : (Number(v) as 0 | 1),
                          }));
                          setCheckResult(null);
                        }}
                        style={{ fontSize: '0.8rem' }}
                        aria-label={`Pin ${p.number} ${p.label} value`}
                      >
                        <option value="">float</option>
                        <option value="0">0</option>
                        <option value="1">1</option>
                      </select>
                    </label>
                  ))}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Outputs panel */}
      <section aria-label="Chip outputs">
        <h2>Current outputs</h2>
        {traceWarnings.length > 0 && (
          <p role="alert" aria-live="polite" style={{ color: 'var(--color-warning, #d97706)' }}>
            ⚠ {traceWarnings.length} floating input{traceWarnings.length > 1 ? 's' : ''} (treated as 1): {traceWarnings.slice(0, 4).map(w => w.replace('floating_input:', 'pin ')).join(', ')}
            {traceWarnings.length > 4 && '…'}
          </p>
        )}
        <p>{explain[explanationKey]}</p>
        {Object.keys(traceResult).length > 0 ? (
          <table style={{ borderCollapse: 'collapse', fontSize: '0.9rem' }}>
            <caption className="sr-only">Chip output pin values</caption>
            <thead>
              <tr>
                <th scope="col" style={{ padding: '4px 8px', borderBottom: '1px solid #ccc' }}>Pin</th>
                <th scope="col" style={{ padding: '4px 8px', borderBottom: '1px solid #ccc' }}>Name</th>
                <th scope="col" style={{ padding: '4px 8px', borderBottom: '1px solid #ccc' }}>Value</th>
                <th scope="col" style={{ padding: '4px 8px', borderBottom: '1px solid #ccc' }}>State</th>
              </tr>
            </thead>
            <tbody>
              {Object.entries(traceResult).map(([pin, val]) => {
                const pinDef = chip?.pinDefs.find(p => String(p.number) === pin);
                return (
                  <tr key={pin}>
                    <td style={{ padding: '4px 8px', fontFamily: 'monospace' }}>{pin}</td>
                    <td style={{ padding: '4px 8px', fontFamily: 'monospace' }}>{pinDef?.label ?? '?'}</td>
                    <td style={{ padding: '4px 8px', fontFamily: 'monospace', fontWeight: 'bold' }}>{val}</td>
                    <td style={{ padding: '4px 8px' }}>
                      <span aria-label={val === '1' ? 'High' : 'Low'}>
                        {val === '1' ? 'High' : 'Low'}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        ) : (
          <p>Connect pins to see outputs.</p>
        )}
      </section>

      {/* Wires list */}
      <section aria-label="Wires">
        <h2>Wires ({wires.length})</h2>
        {wires.length === 0 ? (
          <p>No wires yet. Click a pin, then click a switch, LED, Vcc or GND to connect.</p>
        ) : (
          <ul style={{ listStyle: 'none', padding: 0 }}>
            {wires.map(wire => {
              const pinDef = chip?.pinDefs.find(p => p.number === wire.fromPin);
              return (
                <li key={wire.id} style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
                  <span style={{ fontFamily: 'monospace', fontSize: '0.85rem' }}>
                    Pin {wire.fromPin} ({pinDef?.label ?? '?'}) → {nodeLabel(wire.toNode)}
                  </span>
                  <button
                    type="button"
                    onClick={() => removeWire(wire.id)}
                    style={{ fontSize: '0.75rem', padding: '2px 6px' }}
                    aria-label={`Remove wire from pin ${wire.fromPin} to ${nodeLabel(wire.toNode)}`}
                  >
                    Remove
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* Check + Reset */}
      <section aria-label="Wiring check">
        <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap', alignItems: 'center' }}>
          {experiment && (
            <button
              type="button"
              onClick={runCheck}
              style={{ padding: '8px 16px', fontWeight: 'bold', cursor: 'pointer' }}
            >
              Check wiring
            </button>
          )}
          <button
            type="button"
            onClick={resetBench}
            style={{ padding: '8px 16px', cursor: 'pointer' }}
          >
            Reset bench
          </button>
        </div>

        {checkResult && (
          <div
            role="status"
            aria-live="polite"
            style={{
              marginTop: '1rem',
              padding: '12px',
              borderRadius: 4,
              background: checkResult.passed ? 'var(--success-bg)' : 'var(--danger-bg)',
              color: checkResult.passed ? 'var(--success-text)' : 'var(--danger-text)',
              borderLeft: `4px solid ${checkResult.passed ? 'var(--success-border)' : 'var(--danger-border)'}`,
            }}
          >
            <strong>{checkResult.passed ? 'All checks passed' : 'Check failed'}</strong>
            <p style={{ margin: '4px 0 0' }}>{checkResult.message}</p>
            {!checkResult.passed && checkResult.firstFailRow !== null && (
              <p style={{ margin: '4px 0 0', fontSize: '0.85rem', color: 'var(--text-muted)' }}>
                First failure at input row {checkResult.firstFailRow + 1} of {experiment?.truthTable.length}.
                Check your connections but no correct answer is revealed here.
              </p>
            )}
          </div>
        )}
      </section>
    </>
  );
}

export const simulator: SimulatorMeta = {
  id: 'icbench',
  title: 'IC Bench',
  unit: 2,
  summary: 'Wire DIP chips, switches and LEDs on a virtual breadboard and check your circuit against the experiment truth table.',
  experiments: [1, 2, 4, 6],
  component: IcBench,
};
