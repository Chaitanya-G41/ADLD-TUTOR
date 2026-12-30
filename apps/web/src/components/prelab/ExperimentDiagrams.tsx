import { useEffect, useState, type ReactNode } from 'react';

interface DiagramTab {
  id: string;
  label: string;
  caption: string;
  takeaways: string[];
  renderSvg: () => ReactNode;
}

const SVG_BOX_STYLE = {
  width: '100%',
  height: 'auto',
  background: 'var(--bench-bg)',
  borderRadius: 10,
  border: '1px solid var(--bench-border)',
  display: 'block',
} as const;

/* ---------- Reusable clean IEEE-style SVG gate & symbol helpers ---------- */

function GndSymbol({ x, y }: { x: number; y: number }) {
  return (
    <g stroke="#b7d2cd" strokeWidth="2">
      <line x1={x} y1={y} x2={x} y2={y + 10} />
      <line x1={x - 13} y1={y + 10} x2={x + 13} y2={y + 10} />
      <line x1={x - 8} y1={y + 16} x2={x + 8} y2={y + 16} />
      <line x1={x - 4} y1={y + 22} x2={x + 4} y2={y + 22} />
    </g>
  );
}

function NotGate({
  x,
  y,
  label,
  stroke = '#5cd0c8',
}: {
  x: number;
  y: number;
  label?: string;
  stroke?: string;
}) {
  return (
    <g>
      <polygon
        points={`${x},${y - 11} ${x},${y + 11} ${x + 22},${y}`}
        fill="#1b3a44"
        stroke={stroke}
        strokeWidth="2"
      />
      <circle cx={x + 26} cy={y} r="4" fill="#1b3a44" stroke={stroke} strokeWidth="2" />
      {label && (
        <text
          x={x + 12}
          y={y + 23}
          textAnchor="middle"
          fill="#b7d2cd"
          fontSize="10"
          fontFamily="var(--font-mono)"
        >
          {label}
        </text>
      )}
    </g>
  );
}

function AndOrNandGate({
  x,
  y,
  nand = false,
  label,
  stroke = '#5cd0c8',
  width = 44,
  height = 34,
}: {
  x: number;
  y: number;
  nand?: boolean;
  label?: string;
  stroke?: string;
  width?: number;
  height?: number;
}) {
  const half = height / 2;
  const straight = Math.max(12, width - half);
  return (
    <g>
      <path
        d={`M ${x} ${y - half} L ${x + straight} ${y - half} A ${half} ${half} 0 0 1 ${x + straight} ${y + half} L ${x} ${y + half} Z`}
        fill="#17333d"
        stroke={stroke}
        strokeWidth="2"
      />
      {nand && (
        <circle
          cx={x + straight + half + 4}
          cy={y}
          r="4"
          fill="#17333d"
          stroke={stroke}
          strokeWidth="2"
        />
      )}
      {label && (
        <text
          x={x + width / 2 - 2}
          y={y + 4}
          textAnchor="middle"
          fill="#eef6f4"
          fontSize="10"
          fontFamily="var(--font-mono)"
          fontWeight="700"
        >
          {label}
        </text>
      )}
    </g>
  );
}

function XorGate({
  x,
  y,
  stroke = '#5cd0c8',
  label,
}: {
  x: number;
  y: number;
  stroke?: string;
  label?: string;
}) {
  return (
    <g>
      <path
        d={`M ${x - 6} ${y - 16} Q ${x + 4} ${y} ${x - 6} ${y + 16}`}
        fill="none"
        stroke={stroke}
        strokeWidth="2"
      />
      <path
        d={`M ${x} ${y - 16} Q ${x + 10} ${y} ${x} ${y + 16} Q ${x + 26} ${y + 16} ${x + 40} ${y} Q ${x + 26} ${y - 16} ${x} ${y - 16} Z`}
        fill="#17333d"
        stroke={stroke}
        strokeWidth="2"
      />
      {label && (
        <text
          x={x + 20}
          y={y + 27}
          textAnchor="middle"
          fill="#b7d2cd"
          fontSize="10"
          fontFamily="var(--font-mono)"
        >
          {label}
        </text>
      )}
    </g>
  );
}

/* -------------------- Experiment 01: IC 7483 + 7486 -------------------- */

function Exp1AdderDiagram() {
  const [subMode, setSubMode] = useState(false);
  const wireAccent = subMode ? '#f5b952' : '#38e59d';

  return (
    <div>
      <div className="controls" style={{ justifyContent: 'space-between', marginBottom: 10 }}>
        <div className="pill-row">
          <button
            type="button"
            className={`filter-pill ${!subMode ? 'active' : ''}`}
            onClick={() => setSubMode(false)}
          >
            Cin = 0 · Add (BCD → Excess-3)
          </button>
          <button
            type="button"
            className={`filter-pill ${subMode ? 'active' : ''}`}
            onClick={() => setSubMode(true)}
          >
            Cin = 1 · Sub (Excess-3 → BCD)
          </button>
        </div>
        <span className="badge neutral">IC 7486 (XOR) + IC 7483 (4-Bit Adder)</span>
      </div>

      <svg
        viewBox="0 0 820 350"
        role="img"
        aria-label="Circuit diagram of IC 7483 4-bit parallel adder and subtractor with IC 7486 XOR gates"
        style={SVG_BOX_STYLE}
      >
        {/* Top operand labels */}
        <text x="270" y="24" fill="#eef6f4" fontSize="13" fontFamily="var(--font-mono)" fontWeight="700">
          {subMode ? 'B3..B0 = 0011 (Inverted for −3)' : 'B3..B0 (BCD Input)'}
        </text>

        {[305, 385, 465, 545].map((x, idx) => {
          const bit = 3 - idx;
          const pinIn = [1, 4, 9, 13][idx];
          const pinOut = [3, 6, 8, 11][idx];
          return (
            <g key={bit}>
              <text x={x - 16} y="46" fill="#b7d2cd" fontSize="12" fontFamily="var(--font-mono)">
                B{bit}
              </text>
              <line x1={x - 6} y1="52" x2={x - 6} y2="82" stroke="#b7d2cd" strokeWidth="2" />
              <text x={x - 28} y="74" fill="#89a8a3" fontSize="10" fontFamily="var(--font-mono)">
                p{pinIn}
              </text>

              {/* Vertical XOR gate */}
              <path
                d={`M ${x - 20} 83 Q ${x} 93 ${x + 20} 83 L ${x + 15} 118 Q ${x} 131 ${x} 131 Q ${x} 131 ${x - 15} 118 Z`}
                fill="#1b3a44"
                stroke={wireAccent}
                strokeWidth="2"
              />
              <path
                d={`M ${x - 20} 77 Q ${x} 87 ${x + 20} 77`}
                fill="none"
                stroke={wireAccent}
                strokeWidth="2"
              />
              {/* Control line connection to XOR right input */}
              <line x1={x + 10} y1="62" x2={x + 10} y2="82" stroke={wireAccent} strokeWidth="2" />
              <circle cx={x + 10} cy="62" r="3" fill={wireAccent} />

              {/* Output wire to 7483 */}
              <line x1={x} y1="131" x2={x} y2="176" stroke={wireAccent} strokeWidth="2" />
              <text x={x + 6} y="150" fill="#89a8a3" fontSize="10" fontFamily="var(--font-mono)">
                p{pinOut}
              </text>
              <text x={x - 24} y="168" fill={wireAccent} fontSize="11" fontFamily="var(--font-mono)">
                {subMode ? `B${bit}′` : `B${bit}`}
              </text>
            </g>
          );
        })}

        {/* Shared Control line Cin */}
        <line x1="315" y1="62" x2="655" y2="62" stroke={wireAccent} strokeWidth="2.5" />
        <line x1="655" y1="62" x2="655" y2="222" stroke={wireAccent} strokeWidth="2.5" />
        <line x1="595" y1="222" x2="655" y2="222" stroke={wireAccent} strokeWidth="2.5" />
        <circle cx="655" cy="142" r="4" fill={wireAccent} />
        <text x="668" y="132" fill={wireAccent} fontSize="13" fontFamily="var(--font-mono)" fontWeight="700">
          Cin = {subMode ? '1 (Sub)' : '0 (Add)'}
        </text>
        <text x="668" y="150" fill="#b7d2cd" fontSize="11" fontFamily="var(--font-mono)">
          {subMode ? 'XOR inverts B + 1' : 'XOR passes B'}
        </text>
        <text x="668" y="168" fill="#89a8a3" fontSize="10" fontFamily="var(--font-mono)">
          Pin 13 of 7483
        </text>

        {/* A3..A0 inputs into 7483 */}
        <text x="95" y="114" fill="#eef6f4" fontSize="12" fontFamily="var(--font-mono)" fontWeight="700">
          {subMode ? 'A3..A0 (Excess-3)' : 'A3..A0 = 0011'}
        </text>
        {[104, 148, 192, 236].map((x, idx) => (
          <g key={idx}>
            <text x={x - 9} y="142" fill="#5cd0c8" fontSize="11" fontFamily="var(--font-mono)">
              A{3 - idx}
            </text>
            <line x1={x} y1="148" x2={x} y2="176" stroke="#5cd0c8" strokeWidth="2" />
          </g>
        ))}

        {/* IC 7483 Block */}
        <rect x="85" y="176" width="510" height="96" rx="8" fill="#17333d" stroke="#5cd0c8" strokeWidth="2.5" />
        <text x="340" y="232" textAnchor="middle" fill="#eef6f4" fontSize="22" fontFamily="var(--font-mono)" fontWeight="700">
          IC 7483 (4-Bit Parallel Adder)
        </text>
        <text x="96" y="194" fill="#9fe0b5" fontSize="10" fontFamily="var(--font-mono)">
          p1(A3)  p3(A2)  p8(A1)  p10(A0)
        </text>
        <text x="295" y="194" fill={wireAccent} fontSize="10" fontFamily="var(--font-mono)">
          p16(B3)   p4(B2)    p7(B1)    p11(B0)
        </text>
        <text x="586" y="226" textAnchor="end" fill={wireAccent} fontSize="11" fontFamily="var(--font-mono)">
          Cin (13)
        </text>

        {/* Power pins */}
        <line x1="50" y1="204" x2="85" y2="204" stroke="#f5b952" strokeWidth="2" />
        <text x="10" y="208" fill="#f5b952" fontSize="11" fontFamily="var(--font-mono)">Vcc(5)</text>
        <line x1="50" y1="244" x2="85" y2="244" stroke="#b7d2cd" strokeWidth="2" />
        <text x="10" y="248" fill="#b7d2cd" fontSize="11" fontFamily="var(--font-mono)">GND(12)</text>

        {/* Outputs Cout + S3..S0 */}
        <line x1="150" y1="272" x2="150" y2="310" stroke="#5cd0c8" strokeWidth="2.5" />
        <text x="150" y="328" textAnchor="middle" fill="#5cd0c8" fontSize="12" fontFamily="var(--font-mono)" fontWeight="700">
          Cout (p14)
        </text>

        {[275, 355, 435, 515].map((x, idx) => {
          const pin = [15, 2, 6, 9][idx];
          return (
            <g key={idx}>
              <line x1={x} y1="272" x2={x} y2="310" stroke="#38e59d" strokeWidth="2.5" />
              <text x={x} y="328" textAnchor="middle" fill="#38e59d" fontSize="12" fontFamily="var(--font-mono)" fontWeight="700">
                S{3 - idx} (p{pin})
              </text>
            </g>
          );
        })}
      </svg>

      <div className="notice" style={{ marginTop: 10 }}>
        <p style={{ margin: 0, fontSize: 13.5 }}>
          <strong>How to understand it:</strong>{' '}
          {subMode
            ? 'With Cin = 1, every 7486 XOR gate acts as an inverter (B ⊕ 1 = B′). Feeding Cin = 1 into Pin 13 adds +1, forming exact 2s complement subtraction (A + B′ + 1 = A − B). Note: Cout is inverted for borrow (Cout = 1 means no borrow / positive result; Cout = 0 means negative result — take 2s complement to find magnitude).'
            : 'With Cin = 0, every 7486 XOR gate acts as a buffer (B ⊕ 0 = B). Hardwiring A3..A0 = 0011 adds +3 in binary to any BCD digit B3..B0, directly producing Excess-3 code at S3..S0.'}
        </p>
      </div>
    </div>
  );
}

/* -------------------- Experiment 02: IC 74153 Exact Schematics -------------------- */

function Exp274153Svg({ mode }: { mode: 'adder' | 'subtractor' }) {
  const isSub = mode === 'subtractor';
  // Exact PDF Pages 21 & 23 pin connections:
  // Top pins (left side): I3a(3)=C, I2a(4)=C', I1a(5)=C', I0a(6)=C, S0(14)=B, S1(2)=A
  // Bottom pins (left side):
  //   Adder:      I3b(13)=Logic 1, I2b(12)=C,       I1b(11)=C,       I0b(10)=Logic 0
  //   Subtractor: I3b(13)=C,       I2b(12)=Logic 0, I1b(11)=Logic 1, I0b(10)=C
  return (
    <svg
      viewBox="0 0 820 400"
      role="img"
      aria-label={`IC 74153 ${isSub ? 'Full Subtractor' : 'Full Adder'} exact logic diagram`}
      style={SVG_BOX_STYLE}
    >
      {/* IC 74153 DIP Outline */}
      <rect x="370" y="34" width="195" height="300" rx="6" fill="#17333d" stroke="#5cd0c8" strokeWidth="2.5" />
      {/* Notch */}
      <path d="M 453 34 A 15 15 0 0 0 483 34 Z" fill="#0f232a" stroke="#5cd0c8" strokeWidth="2" />
      <text
        x="485"
        y="196"
        textAnchor="middle"
        fill="#eef6f4"
        fontSize="24"
        fontFamily="var(--font-mono)"
        fontWeight="700"
        transform="rotate(-90 485 196)"
      >
        74153
      </text>

      {/* Left pin labels INSIDE IC (x=378..430) */}
      {[
        { y: 70, lbl: 'I3a', pin: '3' },
        { y: 96, lbl: 'I2a', pin: '4' },
        { y: 122, lbl: 'I1a', pin: '5' },
        { y: 148, lbl: 'I0a', pin: '6' },
        { y: 176, lbl: 'S0', pin: '14' },
        { y: 204, lbl: 'S1', pin: '2' },
        { y: 234, lbl: 'I3b', pin: '13' },
        { y: 260, lbl: 'I2b', pin: '12' },
        { y: 286, lbl: 'I1b', pin: '11' },
        { y: 312, lbl: 'I0b', pin: '10' },
      ].map((p) => (
        <g key={p.lbl}>
          <text x="378" y={p.y + 4} fill="#eef6f4" fontSize="12" fontFamily="var(--font-mono)">
            {p.lbl}
          </text>
          <text x="364" y={p.y + 12} textAnchor="end" fill="#89a8a3" fontSize="10" fontFamily="var(--font-mono)">
            {p.pin}
          </text>
        </g>
      ))}

      {/* C Input Rail (x=76) + 7404 Inverter (y=109) */}
      <text x="34" y="114" fill="#38e59d" fontSize="14" fontFamily="var(--font-mono)" fontWeight="700">C</text>
      <circle cx="52" cy="109" r="3.5" fill="#38e59d" />
      <line x1="52" y1="109" x2="128" y2="109" stroke="#38e59d" strokeWidth="2.5" />
      <circle cx="76" cy="109" r="4" fill="#38e59d" />

      {/* 7404 Inverter */}
      <text x="112" y="124" fill="#89a8a3" fontSize="10" fontFamily="var(--font-mono)">1</text>
      <NotGate x={128} y={109} label="7404 (C′)" stroke="#f5b952" />
      <text x="166" y="124" fill="#89a8a3" fontSize="10" fontFamily="var(--font-mono)">2</text>

      {/* C' to I2a(96) & I1a(122) */}
      <line x1="158" y1="109" x2="215" y2="109" stroke="#f5b952" strokeWidth="2.5" />
      <circle cx="215" cy="109" r="3.5" fill="#f5b952" />
      <line x1="215" y1="96" x2="215" y2="122" stroke="#f5b952" strokeWidth="2.5" />
      <line x1="215" y1="96" x2="370" y2="96" stroke="#f5b952" strokeWidth="2.5" />
      <line x1="215" y1="122" x2="370" y2="122" stroke="#f5b952" strokeWidth="2.5" />

      {/* C trunk up to I3a(70) and down to I0a(148) + MUX B lines */}
      <line x1="76" y1="70" x2="76" y2={isSub ? 312 : 286} stroke="#38e59d" strokeWidth="2.5" />
      <line x1="76" y1="70" x2="370" y2="70" stroke="#38e59d" strokeWidth="2.5" />
      <line x1="76" y1="148" x2="370" y2="148" stroke="#38e59d" strokeWidth="2.5" />
      <circle cx="76" cy="148" r="3.5" fill="#38e59d" />

      {/* Select inputs S0(176)=B, S1(204)=A */}
      <line x1="290" y1="176" x2="370" y2="176" stroke="#5cd0c8" strokeWidth="2.5" />
      <circle cx="290" cy="176" r="4" fill="#5cd0c8" />
      <text x="278" y="180" textAnchor="end" fill="#5cd0c8" fontSize="13" fontFamily="var(--font-mono)" fontWeight="700">B</text>

      <line x1="290" y1="204" x2="370" y2="204" stroke="#5cd0c8" strokeWidth="2.5" />
      <circle cx="290" cy="204" r="4" fill="#5cd0c8" />
      <text x="278" y="208" textAnchor="end" fill="#5cd0c8" fontSize="13" fontFamily="var(--font-mono)" fontWeight="700">A</text>

      {/* MUX B inputs depending on Adder vs Subtractor */}
      {isSub ? (
        <g>
          {/* Subtractor: I3b=C, I2b=0, I1b=1, I0b=C */}
          <line x1="76" y1="234" x2="370" y2="234" stroke="#38e59d" strokeWidth="2.5" />
          <circle cx="76" cy="234" r="3.5" fill="#38e59d" />

          <line x1="240" y1="260" x2="370" y2="260" stroke="#b7d2cd" strokeWidth="2.5" />
          <circle cx="240" cy="260" r="4" fill="#b7d2cd" />
          <text x="228" y="264" textAnchor="end" fill="#b7d2cd" fontSize="12" fontFamily="var(--font-mono)">Logic 0</text>

          <line x1="240" y1="286" x2="370" y2="286" stroke="#9fe0b5" strokeWidth="2.5" />
          <circle cx="240" cy="286" r="4" fill="#9fe0b5" />
          <text x="228" y="290" textAnchor="end" fill="#9fe0b5" fontSize="12" fontFamily="var(--font-mono)">Logic 1</text>

          <line x1="76" y1="312" x2="370" y2="312" stroke="#38e59d" strokeWidth="2.5" />
        </g>
      ) : (
        <g>
          {/* Adder: I3b=1, I2b=C, I1b=C, I0b=0 */}
          <line x1="240" y1="234" x2="370" y2="234" stroke="#9fe0b5" strokeWidth="2.5" />
          <circle cx="240" cy="234" r="4" fill="#9fe0b5" />
          <text x="228" y="238" textAnchor="end" fill="#9fe0b5" fontSize="12" fontFamily="var(--font-mono)">Logic 1</text>

          <line x1="76" y1="260" x2="370" y2="260" stroke="#38e59d" strokeWidth="2.5" />
          <circle cx="76" cy="260" r="3.5" fill="#38e59d" />

          <line x1="76" y1="286" x2="370" y2="286" stroke="#38e59d" strokeWidth="2.5" />

          <line x1="240" y1="312" x2="370" y2="312" stroke="#b7d2cd" strokeWidth="2.5" />
          <circle cx="240" cy="312" r="4" fill="#b7d2cd" />
          <text x="228" y="316" textAnchor="end" fill="#b7d2cd" fontSize="12" fontFamily="var(--font-mono)">Logic 0</text>
        </g>
      )}

      {/* Right side pins: Vcc(16), Ea'(1), Ya(7), Yb(9), Eb'(15) */}
      <text x="556" y="64" textAnchor="end" fill="#89a8a3" fontSize="11" fontFamily="var(--font-mono)">16</text>
      <line x1="565" y1="60" x2="645" y2="60" stroke="#f5b952" strokeWidth="2.5" />
      <circle cx="645" cy="60" r="4" fill="#f5b952" />
      <text x="656" y="64" fill="#f5b952" fontSize="13" fontFamily="var(--font-mono)" fontWeight="700">Vcc</text>

      {/* Ea'(1) */}
      <text x="556" y="96" textAnchor="end" fill="#eef6f4" fontSize="12" fontFamily="var(--font-mono)">Ea′</text>
      <circle cx="570" cy="92" r="4" fill="#17333d" stroke="#b7d2cd" strokeWidth="2" />
      <text x="580" y="106" fill="#89a8a3" fontSize="10" fontFamily="var(--font-mono)">1</text>
      <line x1="574" y1="92" x2="725" y2="92" stroke="#b7d2cd" strokeWidth="2.5" />

      {/* Ya(7) */}
      <text x="556" y="148" textAnchor="end" fill="#38e59d" fontSize="12" fontFamily="var(--font-mono)">Ya</text>
      <text x="574" y="159" fill="#89a8a3" fontSize="10" fontFamily="var(--font-mono)">7</text>
      <line x1="565" y1="144" x2="650" y2="144" stroke="#38e59d" strokeWidth="2.5" />
      <circle cx="650" cy="144" r="4" fill="#38e59d" />
      <text x="650" y="168" textAnchor="middle" fill="#38e59d" fontSize="14" fontFamily="var(--font-mono)" fontWeight="700">
        {isSub ? 'Diff' : 'Sum'}
      </text>

      {/* Yb(9) */}
      <text x="556" y="256" textAnchor="end" fill="#38e59d" fontSize="12" fontFamily="var(--font-mono)">Yb</text>
      <text x="574" y="246" fill="#89a8a3" fontSize="10" fontFamily="var(--font-mono)">9</text>
      <line x1="565" y1="252" x2="650" y2="252" stroke="#38e59d" strokeWidth="2.5" />
      <circle cx="650" cy="252" r="4" fill="#38e59d" />
      <text x="650" y="276" textAnchor="middle" fill="#38e59d" fontSize="14" fontFamily="var(--font-mono)" fontWeight="700">
        {isSub ? 'Borrow' : 'Carry'}
      </text>

      {/* Eb'(15) + ground bus */}
      <text x="556" y="308" textAnchor="end" fill="#eef6f4" fontSize="12" fontFamily="var(--font-mono)">Eb′</text>
      <circle cx="570" cy="304" r="4" fill="#17333d" stroke="#b7d2cd" strokeWidth="2" />
      <text x="580" y="294" fill="#89a8a3" fontSize="10" fontFamily="var(--font-mono)">15</text>
      <line x1="574" y1="304" x2="725" y2="304" stroke="#b7d2cd" strokeWidth="2.5" />
      <line x1="725" y1="92" x2="725" y2="345" stroke="#b7d2cd" strokeWidth="2.5" />
      <circle cx="725" cy="304" r="3.5" fill="#b7d2cd" />
      <GndSymbol x={725} y={345} />

      {/* Bottom Pin 8 Gnd */}
      <text x="468" y="324" textAnchor="middle" fill="#89a8a3" fontSize="11" fontFamily="var(--font-mono)">8</text>
      <line x1="468" y1="334" x2="468" y2="368" stroke="#b7d2cd" strokeWidth="2.5" />
      <circle cx="468" cy="368" r="4" fill="#b7d2cd" />
      <text x="480" y="374" fill="#b7d2cd" fontSize="13" fontFamily="var(--font-mono)" fontWeight="700">Gnd</text>
    </svg>
  );
}

/* -------------------- Experiment 03: Gate-Level Comparators -------------------- */

function getExperimentTabs(expKey: string): DiagramTab[] {
  if (expKey === 'exp-2') {
    return [
      {
        id: 'exp2-fa',
        label: 'Part A · Full Adder (IC 74153)',
        caption: 'Exact Manual Page 21 Logic Diagram: Sum on MUX A (I0a=C, I1a=C′, I2a=C′, I3a=C) and Carry on MUX B (I0b=0, I1b=C, I2b=C, I3b=1).',
        takeaways: [
          'Select lines S1 (Pin 2) ← A, S0 (Pin 14) ← B; active-LOW enables Ea̅ (Pin 1) & Eb̅ (Pin 15) tied to GND.',
          'IC 7404 inverter (Pin 1 → Pin 2) feeds C′ to I1a (5) and I2a (4).',
          'For Carry: I3b(13)=Logic 1, I2b(12)=C, I1b(11)=C, I0b(10)=Logic 0 → Yb(9)=Carry.',
        ],
        renderSvg: () => <Exp274153Svg mode="adder" />,
      },
      {
        id: 'exp2-fs',
        label: 'Part B · Full Subtractor (IC 74153)',
        caption: 'Exact Manual Page 23 Logic Diagram: Diff on MUX A stays identical; Borrow on MUX B swaps to I3b=C, I2b=0, I1b=1, I0b=C.',
        takeaways: [
          'MUX A (Diff = Ya, Pin 7) keeps I0a=C, I1a=C′, I2a=C′, I3a=C.',
          'MUX B (Borrow = Yb, Pin 9): I3b(13)=C, I2b(12)=Logic 0, I1b(11)=Logic 1, I0b(10)=C.',
          'Why: When A=0, B=1 (I1b selected), 0−1 ALWAYS borrows (1); when A=1, B=0 (I2b selected), never borrows (0).',
        ],
        renderSvg: () => <Exp274153Svg mode="subtractor" />,
      },
      {
        id: 'exp2-tree',
        label: 'Assignment 3 · 8:1 & 16:1 MUX Tree',
        caption: 'Manual Page 24 Assignment 3: Cascading 4:1 & 2:1 MUXes for 8:1 MUX, and 8:1 & 4:1 MUXes for 16:1 MUX.',
        takeaways: [
          '8:1 MUX = two 4:1 MUXes (selected by S1,S0) feeding a final 2:1 MUX switched by MSB S2.',
          '16:1 MUX = two 8:1 MUXes (selected by S2,S1,S0) feeding a 4:1 MUX switched by S3.',
        ],
        renderSvg: () => (
          <svg
            viewBox="0 0 820 270"
            role="img"
            aria-label="Assignment 3 8-to-1 and 16-to-1 MUX tree diagrams"
            style={SVG_BOX_STYLE}
          >
            {/* Left: 8:1 */}
            <text x="200" y="28" textAnchor="middle" fill="#eef6f4" fontSize="14" fontFamily="var(--font-mono)" fontWeight="700">
              8:1 MUX (2 × 4:1 + 2:1)
            </text>
            <rect x="60" y="48" width="115" height="72" rx="6" fill="#17333d" stroke="#5cd0c8" strokeWidth="2" />
            <text x="117" y="79" textAnchor="middle" fill="#eef6f4" fontSize="12" fontFamily="var(--font-mono)">4:1 MUX #1</text>
            <text x="117" y="100" textAnchor="middle" fill="#b7d2cd" fontSize="10" fontFamily="var(--font-mono)">I0..I3 (S1,S0)</text>

            <rect x="60" y="142" width="115" height="72" rx="6" fill="#17333d" stroke="#5cd0c8" strokeWidth="2" />
            <text x="117" y="173" textAnchor="middle" fill="#eef6f4" fontSize="12" fontFamily="var(--font-mono)">4:1 MUX #2</text>
            <text x="117" y="194" textAnchor="middle" fill="#b7d2cd" fontSize="10" fontFamily="var(--font-mono)">I4..I7 (S1,S0)</text>

            <rect x="225" y="96" width="95" height="70" rx="6" fill="#1f4f42" stroke="#38e59d" strokeWidth="2" />
            <text x="272" y="128" textAnchor="middle" fill="#eef6f4" fontSize="12" fontFamily="var(--font-mono)">2:1 MUX</text>
            <text x="272" y="148" textAnchor="middle" fill="#38e59d" fontSize="10" fontFamily="var(--font-mono)">Sel: S2</text>

            <line x1="175" y1="84" x2="225" y2="116" stroke="#5cd0c8" strokeWidth="2" />
            <line x1="175" y1="178" x2="225" y2="146" stroke="#5cd0c8" strokeWidth="2" />
            <line x1="320" y1="131" x2="375" y2="131" stroke="#38e59d" strokeWidth="2.5" />
            <text x="384" y="136" fill="#38e59d" fontSize="14" fontFamily="var(--font-mono)" fontWeight="700">f</text>

            {/* Divider */}
            <line x1="418" y1="22" x2="418" y2="245" stroke="#294854" strokeWidth="1.5" strokeDasharray="4 4" />

            {/* Right: 16:1 */}
            <text x="615" y="28" textAnchor="middle" fill="#eef6f4" fontSize="14" fontFamily="var(--font-mono)" fontWeight="700">
              16:1 MUX (2 × 8:1 + 4:1)
            </text>
            <rect x="455" y="48" width="125" height="72" rx="6" fill="#17333d" stroke="#5cd0c8" strokeWidth="2" />
            <text x="517" y="79" textAnchor="middle" fill="#eef6f4" fontSize="12" fontFamily="var(--font-mono)">8:1 MUX #1</text>
            <text x="517" y="100" textAnchor="middle" fill="#b7d2cd" fontSize="10" fontFamily="var(--font-mono)">I0..I7 (S2..S0)</text>

            <rect x="455" y="142" width="125" height="72" rx="6" fill="#17333d" stroke="#5cd0c8" strokeWidth="2" />
            <text x="517" y="173" textAnchor="middle" fill="#eef6f4" fontSize="12" fontFamily="var(--font-mono)">8:1 MUX #2</text>
            <text x="517" y="194" textAnchor="middle" fill="#b7d2cd" fontSize="10" fontFamily="var(--font-mono)">I8..I15 (S2..S0)</text>

            <rect x="630" y="96" width="95" height="70" rx="6" fill="#1f4f42" stroke="#38e59d" strokeWidth="2" />
            <text x="677" y="128" textAnchor="middle" fill="#eef6f4" fontSize="12" fontFamily="var(--font-mono)">4:1 MUX</text>
            <text x="677" y="148" textAnchor="middle" fill="#38e59d" fontSize="10" fontFamily="var(--font-mono)">Sel: S3</text>

            <line x1="580" y1="84" x2="630" y2="116" stroke="#5cd0c8" strokeWidth="2" />
            <line x1="580" y1="178" x2="630" y2="146" stroke="#5cd0c8" strokeWidth="2" />
            <line x1="725" y1="131" x2="778" y2="131" stroke="#38e59d" strokeWidth="2.5" />
            <text x="787" y="136" fill="#38e59d" fontSize="14" fontFamily="var(--font-mono)" fontWeight="700">f</text>
          </svg>
        ),
      },
    ];
  }

  if (expKey === 'exp-3') {
    return [
      {
        id: 'exp3-1bit-diag',
        label: 'Part A · 1-Bit Magnitude Comparator',
        caption: 'Manual Page 26 Gate-Level Schematic: 7404 NOT + 7408 AND produce A>B and A<B; 7486 XOR + 7404 NOT produce A=B.',
        takeaways: [
          'Top 7408 AND receives A and B′ (from 7404) → A > B = A·B′.',
          'Middle 7486 XOR + 7404 NOT (EX-NOR) compares equality → A = B = (A ⊕ B)′.',
          'Bottom 7408 AND receives A′ (from 7404) and B → A < B = A′·B.',
        ],
        renderSvg: () => (
          <svg
            viewBox="0 0 780 270"
            role="img"
            aria-label="1-bit magnitude comparator gate-level logic diagram"
            style={SVG_BOX_STYLE}
          >
            {/* Input A & B */}
            <text x="46" y="114" fill="#eef6f4" fontSize="15" fontFamily="var(--font-mono)" fontWeight="700">A</text>
            <circle cx="72" cy="109" r="4" fill="#5cd0c8" />
            <text x="46" y="160" fill="#eef6f4" fontSize="15" fontFamily="var(--font-mono)" fontWeight="700">B</text>
            <circle cx="72" cy="155" r="4" fill="#5cd0c8" />

            {/* Wire buses from A (y=109) and B (y=155) */}
            <line x1="72" y1="109" x2="210" y2="109" stroke="#5cd0c8" strokeWidth="2" />
            <line x1="72" y1="155" x2="210" y2="155" stroke="#5cd0c8" strokeWidth="2" />
            <circle cx="155" cy="109" r="3.5" fill="#5cd0c8" />
            <circle cx="180" cy="155" r="3.5" fill="#5cd0c8" />

            {/* Top branch -> AND1 (A>B = A.B') */}
            <line x1="155" y1="109" x2="155" y2="46" stroke="#38e59d" strokeWidth="2" />
            <line x1="155" y1="46" x2="430" y2="46" stroke="#38e59d" strokeWidth="2" />
            <line x1="180" y1="68" x2="265" y2="68" stroke="#38e59d" strokeWidth="2" />
            <line x1="180" y1="155" x2="180" y2="68" stroke="#38e59d" strokeWidth="2" />
            <NotGate x={265} y={68} label="7404" stroke="#38e59d" />
            <line x1="295" y1="68" x2="430" y2="68" stroke="#38e59d" strokeWidth="2" />
            <AndOrNandGate x={430} y={57} label="7408" stroke="#38e59d" width={54} height={40} />
            <line x1="484" y1="57" x2="610" y2="57" stroke="#38e59d" strokeWidth="2.5" />
            <circle cx="610" cy="57" r="4" fill="#38e59d" />
            <text x="625" y="62" fill="#38e59d" fontSize="15" fontFamily="var(--font-mono)" fontWeight="700">A &gt; B (A·B′)</text>

            {/* Middle branch -> XOR + NOT (A=B) */}
            <line x1="210" y1="109" x2="210" y2="122" stroke="#5cd0c8" strokeWidth="2" />
            <line x1="210" y1="122" x2="285" y2="122" stroke="#5cd0c8" strokeWidth="2" />
            <line x1="210" y1="155" x2="210" y2="142" stroke="#5cd0c8" strokeWidth="2" />
            <line x1="210" y1="142" x2="285" y2="142" stroke="#5cd0c8" strokeWidth="2" />
            <XorGate x={285} y={132} stroke="#5cd0c8" label="7486" />
            <line x1="325" y1="132" x2="395" y2="132" stroke="#5cd0c8" strokeWidth="2" />
            <NotGate x={395} y={132} label="7404" stroke="#5cd0c8" />
            <line x1="425" y1="132" x2="610" y2="132" stroke="#5cd0c8" strokeWidth="2.5" />
            <circle cx="610" cy="132" r="4" fill="#5cd0c8" />
            <text x="625" y="137" fill="#5cd0c8" fontSize="15" fontFamily="var(--font-mono)" fontWeight="700">A = B ((A⊕B)′)</text>

            {/* Bottom branch -> AND2 (A<B = A'.B) */}
            <line x1="155" y1="109" x2="155" y2="196" stroke="#f5b952" strokeWidth="2" />
            <line x1="155" y1="196" x2="265" y2="196" stroke="#f5b952" strokeWidth="2" />
            <NotGate x={265} y={196} stroke="#f5b952" />
            <text x="277" y="179" textAnchor="middle" fill="#b7d2cd" fontSize="10" fontFamily="var(--font-mono)">7404</text>
            <line x1="295" y1="196" x2="430" y2="196" stroke="#f5b952" strokeWidth="2" />
            <line x1="180" y1="155" x2="180" y2="224" stroke="#f5b952" strokeWidth="2" />
            <line x1="180" y1="224" x2="430" y2="224" stroke="#f5b952" strokeWidth="2" />
            <AndOrNandGate x={430} y={210} label="7408" stroke="#f5b952" width={54} height={42} />
            <line x1="484" y1="210" x2="610" y2="210" stroke="#f5b952" strokeWidth="2.5" />
            <circle cx="610" cy="210" r="4" fill="#f5b952" />
            <text x="625" y="215" fill="#f5b952" fontSize="15" fontFamily="var(--font-mono)" fontWeight="700">A &lt; B (A′·B)</text>
          </svg>
        ),
      },
      {
        id: 'exp3-2bit-diag',
        label: 'Part B · 2-Bit Magnitude Comparator',
        caption: 'Exact Manual Page 28 Gate-Level Logic Diagram: Two 7400/7410 NAND trees compute A>B and A<B using MSB equality X1 = (A1 ⊕ B1)′ from the middle 7486+7404+7408 stage.',
        takeaways: [
          'A = B: X1 = (A1 ⊕ B1)′ (pin 10) AND X0 = (A0 ⊕ B0)′ (pin 12) via 7408 (pin 3).',
          'A > B: Combines (A1·B1′)′ [7400 pin 3] and (X1·A0·B0′)′ [7410 pin 12] into 7400 NAND (pin 6).',
          'A < B: Combines (A1′·B1)′ [7400 pin 8] and (X1·A0′·B0)′ [7410 pin 6] into 7400 NAND (pin 11).',
        ],
        renderSvg: () => (
          <svg
            viewBox="0 0 840 430"
            role="img"
            aria-label="2-bit magnitude comparator gate-level logic diagram matching manual page 28"
            style={SVG_BOX_STYLE}
          >
            {/* ----- TOP: A > B ----- */}
            <text x="48" y="42" fill="#eef6f4" fontSize="13" fontFamily="var(--font-mono)" fontWeight="700">A1</text>
            <line x1="74" y1="38" x2="310" y2="38" stroke="#38e59d" strokeWidth="2" />
            <text x="294" y="34" fill="#89a8a3" fontSize="10" fontFamily="var(--font-mono)">1</text>

            <text x="48" y="72" fill="#eef6f4" fontSize="13" fontFamily="var(--font-mono)" fontWeight="700">B1</text>
            <line x1="74" y1="68" x2="175" y2="68" stroke="#38e59d" strokeWidth="2" />
            <NotGate x={175} y={68} stroke="#38e59d" />
            <line x1="205" y1="68" x2="310" y2="68" stroke="#38e59d" strokeWidth="2" />
            <text x="294" y="64" fill="#89a8a3" fontSize="10" fontFamily="var(--font-mono)">2</text>

            <AndOrNandGate x={310} y={53} nand label="7400" stroke="#38e59d" width={54} height={42} />
            <line x1="372" y1="53" x2="545" y2="53" stroke="#38e59d" strokeWidth="2" />
            <line x1="545" y1="53" x2="545" y2="72" stroke="#38e59d" strokeWidth="2" />
            <text x="382" y="47" fill="#89a8a3" fontSize="10" fontFamily="var(--font-mono)">3</text>

            <text x="48" y="106" fill="#eef6f4" fontSize="13" fontFamily="var(--font-mono)" fontWeight="700">A0</text>
            <line x1="74" y1="102" x2="310" y2="102" stroke="#38e59d" strokeWidth="2" />
            <text x="294" y="98" fill="#89a8a3" fontSize="10" fontFamily="var(--font-mono)">1</text>

            <text x="48" y="132" fill="#eef6f4" fontSize="13" fontFamily="var(--font-mono)" fontWeight="700">B0</text>
            <line x1="74" y1="128" x2="175" y2="128" stroke="#38e59d" strokeWidth="2" />
            <NotGate x={175} y={128} stroke="#38e59d" />
            <line x1="205" y1="128" x2="310" y2="128" stroke="#38e59d" strokeWidth="2" />
            <text x="294" y="124" fill="#89a8a3" fontSize="10" fontFamily="var(--font-mono)">2</text>

            <AndOrNandGate x={310} y={118} nand label="7410" stroke="#38e59d" width={54} height={46} />
            <line x1="372" y1="118" x2="545" y2="118" stroke="#38e59d" strokeWidth="2" />
            <line x1="545" y1="118" x2="545" y2="98" stroke="#38e59d" strokeWidth="2" />
            <text x="382" y="112" fill="#89a8a3" fontSize="10" fontFamily="var(--font-mono)">12</text>

            {/* Final A > B NAND */}
            <AndOrNandGate x={545} y={85} nand label="7400" stroke="#38e59d" width={54} height={42} />
            <line x1="607" y1="85" x2="700" y2="85" stroke="#38e59d" strokeWidth="2.5" />
            <circle cx="700" cy="85" r="4" fill="#38e59d" />
            <text x="714" y="90" fill="#38e59d" fontSize="15" fontFamily="var(--font-mono)" fontWeight="700">A &gt; B (6)</text>

            {/* ----- MIDDLE: A = B ----- */}
            <text x="48" y="190" fill="#eef6f4" fontSize="13" fontFamily="var(--font-mono)" fontWeight="700">A1</text>
            <line x1="74" y1="186" x2="175" y2="186" stroke="#5cd0c8" strokeWidth="2" />
            <text x="48" y="212" fill="#eef6f4" fontSize="13" fontFamily="var(--font-mono)" fontWeight="700">B1</text>
            <line x1="74" y1="208" x2="175" y2="208" stroke="#5cd0c8" strokeWidth="2" />
            <XorGate x={175} y={197} stroke="#5cd0c8" />
            <line x1="215" y1="197" x2="275" y2="197" stroke="#5cd0c8" strokeWidth="2" />
            <NotGate x={275} y={197} stroke="#5cd0c8" />
            <line x1="305" y1="197" x2="545" y2="197" stroke="#5cd0c8" strokeWidth="2" />
            {/* Tap X1 = (A1 xor B1)' at x=265 -> Wait after NotGate at x=415! */}
            <circle cx="430" cy="197" r="4" fill="#5cd0c8" />
            <text x="442" y="190" fill="#5cd0c8" fontSize="10" fontFamily="var(--font-mono)">X1 (p10)</text>
            {/* X1 feed up to A>B 7410 pin 13 and down to A<B 7410 pin 5 */}
            <line x1="430" y1="197" x2="430" y2="152" stroke="#5cd0c8" strokeWidth="1.5" strokeDasharray="4 3" />
            <line x1="430" y1="152" x2="278" y2="152" stroke="#5cd0c8" strokeWidth="1.5" strokeDasharray="4 3" />
            <line x1="278" y1="152" x2="278" y2="136" stroke="#5cd0c8" strokeWidth="1.5" strokeDasharray="4 3" />
            <line x1="278" y1="136" x2="310" y2="136" stroke="#5cd0c8" strokeWidth="1.5" strokeDasharray="4 3" />
            <text x="298" y="148" fill="#89a8a3" fontSize="10" fontFamily="var(--font-mono)">13</text>

            <line x1="430" y1="197" x2="430" y2="412" stroke="#5cd0c8" strokeWidth="1.5" strokeDasharray="4 3" />
            <line x1="430" y1="412" x2="278" y2="412" stroke="#5cd0c8" strokeWidth="1.5" strokeDasharray="4 3" />
            <line x1="278" y1="412" x2="278" y2="392" stroke="#5cd0c8" strokeWidth="1.5" strokeDasharray="4 3" />
            <line x1="278" y1="392" x2="310" y2="392" stroke="#5cd0c8" strokeWidth="1.5" strokeDasharray="4 3" />
            <text x="298" y="405" fill="#89a8a3" fontSize="10" fontFamily="var(--font-mono)">5</text>

            <text x="48" y="246" fill="#eef6f4" fontSize="13" fontFamily="var(--font-mono)" fontWeight="700">A0</text>
            <line x1="74" y1="242" x2="175" y2="242" stroke="#5cd0c8" strokeWidth="2" />
            <text x="48" y="268" fill="#eef6f4" fontSize="13" fontFamily="var(--font-mono)" fontWeight="700">B0</text>
            <line x1="74" y1="264" x2="175" y2="264" stroke="#5cd0c8" strokeWidth="2" />
            <XorGate x={175} y={253} stroke="#5cd0c8" />
            <line x1="215" y1="253" x2="275" y2="253" stroke="#5cd0c8" strokeWidth="2" />
            <NotGate x={275} y={253} stroke="#5cd0c8" />
            <line x1="305" y1="253" x2="545" y2="253" stroke="#5cd0c8" strokeWidth="2" />
            <text x="442" y="246" fill="#5cd0c8" fontSize="10" fontFamily="var(--font-mono)">X0 (p12)</text>

            <AndOrNandGate x={545} y={225} label="7408" stroke="#5cd0c8" width={54} height={44} />
            <line x1="599" y1="225" x2="700" y2="225" stroke="#5cd0c8" strokeWidth="2.5" />
            <circle cx="700" cy="225" r="4" fill="#5cd0c8" />
            <text x="714" y="230" fill="#5cd0c8" fontSize="15" fontFamily="var(--font-mono)" fontWeight="700">A = B (3)</text>

            {/* ----- BOTTOM: A < B ----- */}
            <text x="48" y="302" fill="#eef6f4" fontSize="13" fontFamily="var(--font-mono)" fontWeight="700">A1</text>
            <line x1="74" y1="298" x2="175" y2="298" stroke="#f5b952" strokeWidth="2" />
            <NotGate x={175} y={298} stroke="#f5b952" />
            <line x1="205" y1="298" x2="310" y2="298" stroke="#f5b952" strokeWidth="2" />
            <text x="294" y="294" fill="#89a8a3" fontSize="10" fontFamily="var(--font-mono)">9</text>

            <text x="48" y="330" fill="#eef6f4" fontSize="13" fontFamily="var(--font-mono)" fontWeight="700">B1</text>
            <line x1="74" y1="326" x2="310" y2="326" stroke="#f5b952" strokeWidth="2" />
            <text x="290" y="322" fill="#89a8a3" fontSize="10" fontFamily="var(--font-mono)">10</text>

            <AndOrNandGate x={310} y={312} nand label="7400" stroke="#f5b952" width={54} height={42} />
            <line x1="372" y1="312" x2="545" y2="312" stroke="#f5b952" strokeWidth="2" />
            <line x1="545" y1="312" x2="545" y2="332" stroke="#f5b952" strokeWidth="2" />
            <text x="382" y="306" fill="#89a8a3" fontSize="10" fontFamily="var(--font-mono)">8</text>

            <text x="48" y="366" fill="#eef6f4" fontSize="13" fontFamily="var(--font-mono)" fontWeight="700">A0</text>
            <line x1="74" y1="362" x2="175" y2="362" stroke="#f5b952" strokeWidth="2" />
            <NotGate x={175} y={362} stroke="#f5b952" />
            <line x1="205" y1="362" x2="310" y2="362" stroke="#f5b952" strokeWidth="2" />
            <text x="294" y="358" fill="#89a8a3" fontSize="10" fontFamily="var(--font-mono)">3</text>

            <text x="48" y="394" fill="#eef6f4" fontSize="13" fontFamily="var(--font-mono)" fontWeight="700">B0</text>
            <line x1="74" y1="390" x2="310" y2="390" stroke="#f5b952" strokeWidth="2" />
            <text x="294" y="386" fill="#89a8a3" fontSize="10" fontFamily="var(--font-mono)">4</text>

            <AndOrNandGate x={310} y={376} nand label="7410" stroke="#f5b952" width={54} height={46} />
            <line x1="372" y1="376" x2="545" y2="376" stroke="#f5b952" strokeWidth="2" />
            <line x1="545" y1="376" x2="545" y2="358" stroke="#f5b952" strokeWidth="2" />
            <text x="382" y="370" fill="#89a8a3" fontSize="10" fontFamily="var(--font-mono)">6</text>

            <AndOrNandGate x={545} y={345} nand label="7400" stroke="#f5b952" width={54} height={42} />
            <line x1="607" y1="345" x2="700" y2="345" stroke="#f5b952" strokeWidth="2.5" />
            <circle cx="700" cy="345" r="4" fill="#f5b952" />
            <text x="714" y="350" fill="#f5b952" fontSize="15" fontFamily="var(--font-mono)" fontWeight="700">A &lt; B (11)</text>
          </svg>
        ),
      },
    ];
  }

  if (expKey === 'exp-4') {
    return [
      {
        id: 'exp4-74139-diag',
        label: 'Part A · Binary → Gray (IC 74139)',
        caption: 'Exact Manual Page 30 Circuit Diagram: IC 74139 Dual 2:4 Decoder (active-LOW outputs) + two 4-input NAND gates (IC 7420) + 7404 inverter on B2.',
        takeaways: [
          'Upper half: 1S0(14)=B0, 1S1(13)=B1, E1̅(15)=B2 → active-LOW minterms 1Y0̅(12), 1Y1̅(11), 1Y2̅(10), 1Y3̅(9).',
          'Lower half: 2S0(2)=B0, 2S1(3)=B1, E2̅(1)=B2′ (via 7404) → active-LOW minterms 2Y0̅(4), 2Y1̅(5), 2Y2̅(6), 2Y3̅(7).',
          '7420 #1 (p6): NAND(1Y1̅, 1Y2̅, 2Y1̅, 2Y2̅) = G0 = Σm(1,2,5,6);  7420 #2 (p8): NAND(1Y2̅, 1Y3̅, 2Y0̅, 2Y1̅) = G1 = Σm(2,3,4,5);  G2 = B2.',
        ],
        renderSvg: () => (
          <svg
            viewBox="0 0 820 330"
            role="img"
            aria-label="Binary to Gray converter circuit diagram using IC 74139 and IC 7420"
            style={SVG_BOX_STYLE}
          >
            {/* Left Inputs B0, B1, B2 */}
            <text x="36" y="72" fill="#5cd0c8" fontSize="14" fontFamily="var(--font-mono)" fontWeight="700">B0</text>
            <line x1="65" y1="68" x2="295" y2="68" stroke="#5cd0c8" strokeWidth="2" />
            <line x1="125" y1="68" x2="125" y2="196" stroke="#5cd0c8" strokeWidth="2" />
            <line x1="125" y1="196" x2="295" y2="196" stroke="#5cd0c8" strokeWidth="2" />

            <text x="36" y="102" fill="#5cd0c8" fontSize="14" fontFamily="var(--font-mono)" fontWeight="700">B1</text>
            <line x1="65" y1="98" x2="295" y2="98" stroke="#5cd0c8" strokeWidth="2" />
            <line x1="150" y1="98" x2="150" y2="224" stroke="#5cd0c8" strokeWidth="2" />
            <line x1="150" y1="224" x2="295" y2="224" stroke="#5cd0c8" strokeWidth="2" />

            <text x="36" y="256" fill="#f5b952" fontSize="14" fontFamily="var(--font-mono)" fontWeight="700">B2</text>
            <line x1="65" y1="252" x2="175" y2="252" stroke="#f5b952" strokeWidth="2" />
            {/* B2 -> E1'(15) */}
            <line x1="110" y1="252" x2="110" y2="126" stroke="#f5b952" strokeWidth="2" />
            <line x1="110" y1="126" x2="295" y2="126" stroke="#f5b952" strokeWidth="2" />
            {/* B2 -> 7404 -> E2'(1) */}
            <NotGate x={175} y={252} label="7404" stroke="#f5b952" />
            <line x1="205" y1="252" x2="295" y2="252" stroke="#f5b952" strokeWidth="2" />
            {/* B2 straight out to G2 at bottom */}
            <line x1="90" y1="252" x2="90" y2="300" stroke="#f5b952" strokeWidth="2.5" />
            <line x1="90" y1="300" x2="725" y2="300" stroke="#f5b952" strokeWidth="2.5" />
            <circle cx="725" cy="300" r="4" fill="#f5b952" />
            <text x="738" y="305" fill="#f5b952" fontSize="15" fontFamily="var(--font-mono)" fontWeight="700">G2 = B2</text>

            {/* IC 74139 */}
            <rect x="295" y="38" width="145" height="240" rx="6" fill="#17333d" stroke="#5cd0c8" strokeWidth="2.5" />
            <text x="367" y="166" textAnchor="middle" fill="#eef6f4" fontSize="19" fontFamily="var(--font-mono)" fontWeight="700" transform="rotate(-90 367 166)">
              74139
            </text>
            {[
              { y: 68, lbl: '1S0(14)' },
              { y: 98, lbl: '1S1(13)' },
              { y: 126, lbl: "E1'(15)" },
              { y: 196, lbl: '2S0(2)' },
              { y: 224, lbl: '2S1(3)' },
              { y: 252, lbl: "E2'(1)" },
            ].map((p) => (
              <text key={p.lbl} x="303" y={p.y + 4} fill="#eef6f4" fontSize="11" fontFamily="var(--font-mono)">
                {p.lbl}
              </text>
            ))}

            {/* Right outputs of 74139 with active-LOW bubbles */}
            {[
              { y: 54, lbl: "1Y0'(12)" },
              { y: 80, lbl: "1Y1'(11)" },
              { y: 106, lbl: "1Y2'(10)" },
              { y: 132, lbl: "1Y3'(9)" },
              { y: 176, lbl: "2Y0'(4)" },
              { y: 202, lbl: "2Y1'(5)" },
              { y: 228, lbl: "2Y2'(6)" },
              { y: 254, lbl: "2Y3'(7)" },
            ].map((p) => (
              <g key={p.lbl}>
                <text x="434" y={p.y + 4} textAnchor="end" fill="#eef6f4" fontSize="10.5" fontFamily="var(--font-mono)">
                  {p.lbl}
                </text>
                <circle cx="444" cy={p.y} r="3.5" fill="#17333d" stroke="#38e59d" strokeWidth="2" />
              </g>
            ))}

            {/* Routing to 7420 #1 (G0 at y=98) */}
            <line x1="448" y1="80" x2="575" y2="80" stroke="#38e59d" strokeWidth="1.8" />
            <line x1="448" y1="106" x2="535" y2="106" stroke="#38e59d" strokeWidth="1.8" />
            <line x1="535" y1="106" x2="535" y2="90" stroke="#38e59d" strokeWidth="1.8" />
            <line x1="535" y1="90" x2="575" y2="90" stroke="#38e59d" strokeWidth="1.8" />

            <line x1="448" y1="202" x2="495" y2="202" stroke="#38e59d" strokeWidth="1.8" />
            <line x1="495" y1="202" x2="495" y2="102" stroke="#38e59d" strokeWidth="1.8" />
            <line x1="495" y1="102" x2="575" y2="102" stroke="#38e59d" strokeWidth="1.8" />

            <line x1="448" y1="228" x2="515" y2="228" stroke="#38e59d" strokeWidth="1.8" />
            <line x1="515" y1="228" x2="515" y2="114" stroke="#38e59d" strokeWidth="1.8" />
            <line x1="515" y1="114" x2="575" y2="114" stroke="#38e59d" strokeWidth="1.8" />

            <AndOrNandGate x={575} y={98} nand label="7420" stroke="#38e59d" width={60} height={48} />
            <line x1="643" y1="98" x2="725" y2="98" stroke="#38e59d" strokeWidth="2.5" />
            <circle cx="725" cy="98" r="4" fill="#38e59d" />
            <text x="738" y="103" fill="#38e59d" fontSize="15" fontFamily="var(--font-mono)" fontWeight="700">G0 (p6)</text>

            {/* Routing to 7420 #2 (G1 at y=200) */}
            <line x1="535" y1="106" x2="535" y2="178" stroke="#5cd0c8" strokeWidth="1.8" />
            <line x1="535" y1="178" x2="575" y2="178" stroke="#5cd0c8" strokeWidth="1.8" />
            <line x1="448" y1="132" x2="552" y2="132" stroke="#5cd0c8" strokeWidth="1.8" />
            <line x1="552" y1="132" x2="552" y2="190" stroke="#5cd0c8" strokeWidth="1.8" />
            <line x1="552" y1="190" x2="575" y2="190" stroke="#5cd0c8" strokeWidth="1.8" />

            <line x1="448" y1="176" x2="560" y2="176" stroke="#5cd0c8" strokeWidth="1.8" />
            <line x1="560" y1="176" x2="560" y2="202" stroke="#5cd0c8" strokeWidth="1.8" />
            <line x1="560" y1="202" x2="575" y2="202" stroke="#5cd0c8" strokeWidth="1.8" />

            <line x1="495" y1="202" x2="495" y2="214" stroke="#5cd0c8" strokeWidth="1.8" />
            <line x1="495" y1="214" x2="575" y2="214" stroke="#5cd0c8" strokeWidth="1.8" />

            <AndOrNandGate x={575} y={196} nand label="7420" stroke="#5cd0c8" width={60} height={48} />
            <line x1="643" y1="196" x2="725" y2="196" stroke="#5cd0c8" strokeWidth="2.5" />
            <circle cx="725" cy="196" r="4" fill="#5cd0c8" />
            <text x="738" y="201" fill="#5cd0c8" fontSize="15" fontFamily="var(--font-mono)" fontWeight="700">G1 (p8)</text>
          </svg>
        ),
      },
      {
        id: 'exp4-7447-diag',
        label: 'Part B1 · BCD → 7-Segment (IC 7447)',
        caption: 'Exact Manual Page 32 Circuit Diagram: 7447 active-LOW outputs a..g (pins 9–15) drive Common Anode 7-segment display (Vcc → Common pin 1).',
        takeaways: [
          'Tie LT̅(3), BI/RBO̅(4), RBI̅(5) to +5V (Vcc) and GND(8) to 0V.',
          'Each segment pin outputs 0 (LOW) to sink current from Common +5V and light that LED.',
        ],
        renderSvg: () => (
          <svg
            viewBox="0 0 820 310"
            role="img"
            aria-label="IC 7447 BCD to 7-segment Common Anode circuit diagram"
            style={SVG_BOX_STYLE}
          >
            {/* 7447 Box */}
            <rect x="200" y="34" width="170" height="230" rx="6" fill="#17333d" stroke="#5cd0c8" strokeWidth="2.5" />
            <text x="285" y="148" textAnchor="middle" fill="#eef6f4" fontSize="22" fontFamily="var(--font-mono)" fontWeight="700">
              7447
            </text>
            <text x="285" y="168" textAnchor="middle" fill="#b7d2cd" fontSize="10" fontFamily="var(--font-mono)">
              BCD Decoder/Driver
            </text>

            {/* BCD Inputs D(6), C(2), B(1), A(7) */}
            {[
              { y: 66, lbl: 'D', pin: '6' },
              { y: 96, lbl: 'C', pin: '2' },
              { y: 126, lbl: 'B', pin: '1' },
              { y: 156, lbl: 'A', pin: '7' },
            ].map((p) => (
              <g key={p.lbl}>
                <circle cx="80" cy={p.y} r="4" fill="#5cd0c8" />
                <text x="64" y={p.y + 4} textAnchor="end" fill="#5cd0c8" fontSize="13" fontFamily="var(--font-mono)" fontWeight="700">{p.lbl}</text>
                <line x1="80" y1={p.y} x2="200" y2={p.y} stroke="#5cd0c8" strokeWidth="2" />
                <text x="190" y={p.y - 4} textAnchor="end" fill="#89a8a3" fontSize="10" fontFamily="var(--font-mono)">{p.pin}</text>
              </g>
            ))}

            {/* Active-low control pins RBO'(4), LT'(3), RBI'(5) -> Vcc */}
            {[
              { y: 196, lbl: "RBO'", pin: '4' },
              { y: 218, lbl: "Test'", pin: '3' },
              { y: 240, lbl: "RBI'", pin: '5' },
            ].map((p) => (
              <g key={p.lbl}>
                <circle cx="195" cy={p.y} r="3.5" fill="#17333d" stroke="#f5b952" strokeWidth="2" />
                <text x="208" y={p.y + 4} fill="#f5b952" fontSize="11" fontFamily="var(--font-mono)">{p.lbl}({p.pin})</text>
                <line x1="130" y1={p.y} x2="191" y2={p.y} stroke="#f5b952" strokeWidth="2" />
              </g>
            ))}
            <line x1="130" y1="196" x2="130" y2="240" stroke="#f5b952" strokeWidth="2" />
            <line x1="85" y1="218" x2="130" y2="218" stroke="#f5b952" strokeWidth="2" />
            <circle cx="85" cy="218" r="4" fill="#f5b952" />
            <text x="72" y="222" textAnchor="end" fill="#f5b952" fontSize="12" fontFamily="var(--font-mono)" fontWeight="700">Vcc (+5V)</text>

            {/* Bottom Vcc(16) and Gnd(8) */}
            <text x="380" y="244" fill="#f5b952" fontSize="11" fontFamily="var(--font-mono)">16 → Vcc</text>
            <text x="380" y="262" fill="#b7d2cd" fontSize="11" fontFamily="var(--font-mono)">8 → Gnd</text>

            {/* Segment lines g..a to Display */}
            {[
              { y: 58, seg: 'g', p7447: '14', pDisp: '3' },
              { y: 84, seg: 'f', p7447: '15', pDisp: '2' },
              { y: 110, seg: 'e', p7447: '9', pDisp: '4' },
              { y: 136, seg: 'd', p7447: '10', pDisp: '5' },
              { y: 162, seg: 'c', p7447: '11', pDisp: '8' },
              { y: 188, seg: 'b', p7447: '12', pDisp: '9' },
              { y: 214, seg: 'a', p7447: '13', pDisp: '10' },
            ].map((s) => (
              <g key={s.seg}>
                <circle cx="375" cy={s.y} r="3.5" fill="#17333d" stroke="#38e59d" strokeWidth="2" />
                <line x1="379" y1={s.y} x2="545" y2={s.y} stroke="#38e59d" strokeWidth="2" />
                <text x="385" y={s.y - 4} fill="#89a8a3" fontSize="10" fontFamily="var(--font-mono)">p{s.p7447}</text>
                <text x="462" y={s.y - 4} textAnchor="middle" fill="#9fe0b5" fontSize="11" fontFamily="var(--font-mono)">seg {s.seg}'</text>
                <text x="536" y={s.y - 4} textAnchor="end" fill="#89a8a3" fontSize="10" fontFamily="var(--font-mono)">p{s.pDisp}</text>
              </g>
            ))}

            {/* Common Anode 7-Segment Box */}
            <rect x="545" y="34" width="195" height="230" rx="8" fill="#132b33" stroke="#38e59d" strokeWidth="2.5" />
            <text x="642" y="64" textAnchor="middle" fill="#38e59d" fontSize="13" fontFamily="var(--font-mono)" fontWeight="700">
              Common Anode Display
            </text>
            {/* Visual '8.' graphic inside */}
            <rect x="615" y="88" width="54" height="8" rx="3" fill="#38e59d" />
            <rect x="610" y="96" width="8" height="40" rx="3" fill="#38e59d" />
            <rect x="666" y="96" width="8" height="40" rx="3" fill="#38e59d" />
            <rect x="615" y="137" width="54" height="8" rx="3" fill="#38e59d" />
            <rect x="610" y="146" width="8" height="40" rx="3" fill="#38e59d" />
            <rect x="666" y="146" width="8" height="40" rx="3" fill="#38e59d" />
            <rect x="615" y="187" width="54" height="8" rx="3" fill="#38e59d" />
            <text x="642" y="230" textAnchor="middle" fill="#f5b952" fontSize="11" fontFamily="var(--font-mono)">
              Pin 1 (Common) → +5V
            </text>
          </svg>
        ),
      },
      {
        id: 'exp4-74147-diag',
        label: 'Part B2 · Priority Encoder (IC 74147)',
        caption: 'Exact Manual Page 34 Logic Diagram: 9 active-LOW inputs (pins 11,12,13,1,2,3,4,5,10) encode to 4 active-LOW outputs A̅(9), B̅(7), C̅(6), D̅(14).',
        takeaways: [
          'Input 9 (Pin 10) has highest priority; when all inputs 1–9 are HIGH, A̅ B̅ C̅ D̅ = 1 1 1 1 (implied zero).',
          'Power pins: Vcc = Pin 16, GND = Pin 8.',
        ],
        renderSvg: () => (
          <svg
            viewBox="0 0 820 315"
            role="img"
            aria-label="IC 74147 9-to-4 priority encoder exact logic diagram"
            style={SVG_BOX_STYLE}
          >
            <rect x="295" y="28" width="220" height="256" rx="6" fill="#17333d" stroke="#5cd0c8" strokeWidth="2.5" />
            <text x="405" y="160" textAnchor="middle" fill="#eef6f4" fontSize="22" fontFamily="var(--font-mono)" fontWeight="700" transform="rotate(-90 405 160)">
              IC 74147
            </text>

            {[
              { y: 50, inNum: 1, pin: 11 },
              { y: 76, inNum: 2, pin: 12 },
              { y: 102, inNum: 3, pin: 13 },
              { y: 128, inNum: 4, pin: 1 },
              { y: 154, inNum: 5, pin: 2 },
              { y: 180, inNum: 6, pin: 3 },
              { y: 206, inNum: 7, pin: 4 },
              { y: 232, inNum: 8, pin: 5 },
              { y: 258, inNum: 9, pin: 10 },
            ].map((p) => (
              <g key={p.inNum}>
                <circle cx="190" cy={p.y} r="3.5" fill="#5cd0c8" />
                <line x1="190" y1={p.y} x2="286" y2={p.y} stroke="#5cd0c8" strokeWidth="2" />
                <circle cx="290" cy={p.y} r="4" fill="#17333d" stroke="#5cd0c8" strokeWidth="2" />
                <text x="176" y={p.y + 4} textAnchor="end" fill="#5cd0c8" fontSize="12" fontFamily="var(--font-mono)">
                  I{p.inNum}' {p.inNum === 9 ? '(Highest)' : ''}
                </text>
                <text x="275" y={p.y - 4} textAnchor="end" fill="#89a8a3" fontSize="10" fontFamily="var(--font-mono)">p{p.pin}</text>
              </g>
            ))}

            {/* Right Outputs */}
            {[
              { y: 80, lbl: "A' (LSB)", pin: 9 },
              { y: 125, lbl: "B'", pin: 7 },
              { y: 170, lbl: "C'", pin: 6 },
              { y: 215, lbl: "D' (MSB)", pin: 14 },
            ].map((o) => (
              <g key={o.lbl}>
                <circle cx="520" cy={o.y} r="4" fill="#17333d" stroke="#38e59d" strokeWidth="2" />
                <line x1="524" y1={o.y} x2="620" y2={o.y} stroke="#38e59d" strokeWidth="2.5" />
                <circle cx="620" cy={o.y} r="4" fill="#38e59d" />
                <text x="634" y={o.y + 4} fill="#38e59d" fontSize="14" fontFamily="var(--font-mono)" fontWeight="700">
                  {o.lbl} (p{o.pin})
                </text>
              </g>
            ))}

            <text x="530" y="48" fill="#f5b952" fontSize="12" fontFamily="var(--font-mono)">Pin 16 → Vcc</text>
            <text x="530" y="272" fill="#b7d2cd" fontSize="12" fontFamily="var(--font-mono)">Pin 8 → Gnd</text>
          </svg>
        ),
      },
    ];
  }

  if (expKey === 'exp-5') {
    return [
      {
        id: 'exp5-msjk-diag',
        label: 'Master-Slave JK Flip-Flop (NAND)',
        caption: 'Exact Manual Page 37 Gate-Level Diagram: Master stage (2× 7410 + 7400/7410 latch) samples J,K when CLK=1; Slave stage (7400 + 7410 with Pr′, Cr′) updates Qs on CLK′=1 (CLK=0).',
        takeaways: [
          'Clock inverter (bottom 7400) ensures Master (CLK) and Slave (CLK′) never enable at the same time — eliminating race-around.',
          'Feedback crosses from Qs′ into the upper J-gate (7410) and from Qs into the lower K-gate (7410).',
          'Pr′ (Preset) forces Qs=1 and Cr′ (Clear) forces Qs′=1 (Qs=0) when pulled LOW.',
        ],
        renderSvg: () => (
          <svg
            viewBox="0 0 840 315"
            role="img"
            aria-label="Master-Slave JK flip-flop gate-level circuit using 7410 and 7400 NAND gates"
            style={SVG_BOX_STYLE}
          >
            {/* Labels */}
            <text x="245" y="24" textAnchor="middle" fill="#5cd0c8" fontSize="13" fontFamily="var(--font-mono)" fontWeight="700">MASTER (Enabled CLK = 1)</text>
            <text x="615" y="24" textAnchor="middle" fill="#38e59d" fontSize="13" fontFamily="var(--font-mono)" fontWeight="700">SLAVE (Enabled CLK′ = 1)</text>

            {/* Qs' outer feedback wire along top (y=40) & Qs outer feedback wire along bottom (y=260) */}
            <path d="M 760 88 L 760 40 L 82 40 L 82 78 L 125 78" fill="none" stroke="#89a8a3" strokeWidth="1.6" strokeDasharray="4 3" />
            <path d="M 780 202 L 780 250 L 82 250 L 82 214 L 125 214" fill="none" stroke="#89a8a3" strokeWidth="1.6" strokeDasharray="4 3" />

            {/* J & K inputs */}
            <text x="42" y="96" fill="#5cd0c8" fontSize="14" fontFamily="var(--font-mono)" fontWeight="700">J</text>
            <line x1="60" y1="92" x2="125" y2="92" stroke="#5cd0c8" strokeWidth="2" />
            <text x="42" y="200" fill="#5cd0c8" fontSize="14" fontFamily="var(--font-mono)" fontWeight="700">K</text>
            <line x1="60" y1="196" x2="125" y2="196" stroke="#5cd0c8" strokeWidth="2" />

            {/* Master steering 7410 gates */}
            <AndOrNandGate x={125} y={92} nand label="7410" stroke="#5cd0c8" width={54} height={42} />
            <AndOrNandGate x={125} y={196} nand label="7410" stroke="#5cd0c8" width={54} height={42} />

            {/* Master Latch 7410 */}
            <line x1="187" y1="92" x2="255" y2="92" stroke="#5cd0c8" strokeWidth="2" />
            <line x1="187" y1="196" x2="255" y2="196" stroke="#5cd0c8" strokeWidth="2" />
            <AndOrNandGate x={255} y={96} nand label="7410" stroke="#5cd0c8" width={54} height={40} />
            <AndOrNandGate x={255} y={192} nand label="7410" stroke="#5cd0c8" width={54} height={40} />
            {/* Cross couple Qm <-> Qm' */}
            <line x1="322" y1="96" x2="435" y2="96" stroke="#38e59d" strokeWidth="2" />
            <line x1="322" y1="192" x2="435" y2="192" stroke="#38e59d" strokeWidth="2" />
            <path d="M 338 96 L 338 134 L 240 164 L 240 184 L 255 184" fill="none" stroke="#5cd0c8" strokeWidth="1.5" />
            <path d="M 338 192 L 338 154 L 240 124 L 240 104 L 255 104" fill="none" stroke="#5cd0c8" strokeWidth="1.5" />
            <text x="366" y="88" fill="#38e59d" fontSize="12" fontFamily="var(--font-mono)" fontWeight="700">Qm</text>
            <text x="366" y="210" fill="#38e59d" fontSize="12" fontFamily="var(--font-mono)" fontWeight="700">Qm′</text>

            {/* Slave steering 7400 */}
            <AndOrNandGate x={435} y={102} nand label="7400" stroke="#38e59d" width={54} height={40} />
            <AndOrNandGate x={435} y={186} nand label="7400" stroke="#38e59d" width={54} height={40} />

            {/* Slave Latch 7410 with Pr' & Cr' */}
            <line x1="497" y1="102" x2="590" y2="102" stroke="#38e59d" strokeWidth="2" />
            <line x1="497" y1="186" x2="590" y2="186" stroke="#38e59d" strokeWidth="2" />
            <AndOrNandGate x={590} y={96} nand label="7410" stroke="#38e59d" width={54} height={42} />
            <AndOrNandGate x={590} y={192} nand label="7410" stroke="#38e59d" width={54} height={42} />

            {/* Pr' and Cr' */}
            <line x1="590" y1="84" x2="545" y2="84" stroke="#f5b952" strokeWidth="2" />
            <line x1="545" y1="84" x2="545" y2="62" stroke="#f5b952" strokeWidth="2" />
            <text x="545" y="56" textAnchor="middle" fill="#f5b952" fontSize="12" fontFamily="var(--font-mono)" fontWeight="700">Pr′</text>

            <line x1="590" y1="204" x2="545" y2="204" stroke="#f5b952" strokeWidth="2" />
            <line x1="545" y1="204" x2="545" y2="228" stroke="#f5b952" strokeWidth="2" />
            <text x="545" y="242" textAnchor="middle" fill="#f5b952" fontSize="12" fontFamily="var(--font-mono)" fontWeight="700">Cr′</text>

            {/* Cross couple Qs <-> Qs' */}
            <path d="M 672 96 L 672 134 L 574 164 L 574 182 L 590 182" fill="none" stroke="#38e59d" strokeWidth="1.5" />
            <path d="M 672 192 L 672 154 L 574 124 L 574 106 L 590 106" fill="none" stroke="#38e59d" strokeWidth="1.5" />

            <line x1="652" y1="96" x2="780" y2="96" stroke="#38e59d" strokeWidth="2.5" />
            <text x="790" y="100" fill="#38e59d" fontSize="15" fontFamily="var(--font-mono)" fontWeight="700">Qs</text>
            <line x1="652" y1="192" x2="760" y2="192" stroke="#38e59d" strokeWidth="2.5" />
            <text x="790" y="196" fill="#38e59d" fontSize="15" fontFamily="var(--font-mono)" fontWeight="700">Qs′</text>

            {/* Bottom CLK line + 7400 inverter */}
            <text x="34" y="288" fill="#f5b952" fontSize="14" fontFamily="var(--font-mono)" fontWeight="700">CLK</text>
            <line x1="66" y1="284" x2="310" y2="284" stroke="#f5b952" strokeWidth="2.5" />
            <line x1="102" y1="284" x2="102" y2="106" stroke="#f5b952" strokeWidth="2" />
            <line x1="102" y1="106" x2="125" y2="106" stroke="#f5b952" strokeWidth="2" />
            <line x1="102" y1="184" x2="125" y2="184" stroke="#f5b952" strokeWidth="2" />

            <AndOrNandGate x={310} y={284} nand label="7400 Inv" stroke="#f5b952" width={68} height={32} />
            <line x1="386" y1="284" x2="412" y2="284" stroke="#f5b952" strokeWidth="2.5" />
            <line x1="412" y1="284" x2="412" y2="112" stroke="#f5b952" strokeWidth="2" />
            <line x1="412" y1="112" x2="435" y2="112" stroke="#f5b952" strokeWidth="2" />
            <line x1="412" y1="176" x2="435" y2="176" stroke="#f5b952" strokeWidth="2" />
            <text x="418" y="276" fill="#f5b952" fontSize="11" fontFamily="var(--font-mono)">CLK′</text>
          </svg>
        ),
      },
      {
        id: 'exp5-dt-diag',
        label: 'D & T Flip-Flop Conversions',
        caption: 'Manual Page 12 Assignment: Convert Master-Slave JK Flip-Flop to D Flip-Flop (K=D′) and T Flip-Flop (J=K=T).',
        takeaways: [
          'D Flip-Flop: D drives J directly, and D′ (inverted) drives K so Q⁺ = D.',
          'T Flip-Flop: Single toggle input T ties both J and K together (T=0 Holds, T=1 Toggles).',
        ],
        renderSvg: () => (
          <svg viewBox="0 0 800 230" role="img" aria-label="D and T flip-flops realized using Master-Slave JK" style={SVG_BOX_STYLE}>
            <text x="200" y="28" textAnchor="middle" fill="#5cd0c8" fontSize="14" fontFamily="var(--font-mono)" fontWeight="700">D Flip-Flop (K = D′)</text>
            <rect x="145" y="48" width="155" height="140" rx="6" fill="#17333d" stroke="#5cd0c8" strokeWidth="2" />
            <text x="234" y="114" textAnchor="middle" fill="#eef6f4" fontSize="13" fontFamily="var(--font-mono)">MASTER-SLAVE</text>
            <text x="234" y="132" textAnchor="middle" fill="#b7d2cd" fontSize="11" fontFamily="var(--font-mono)">JK FF</text>
            <text x="157" y="78" fill="#38e59d" fontSize="12" fontFamily="var(--font-mono)">J</text>
            <text x="157" y="162" fill="#f5b952" fontSize="12" fontFamily="var(--font-mono)">K</text>
            <text x="157" y="122" fill="#5cd0c8" fontSize="11" fontFamily="var(--font-mono)">CLK</text>
            <line x1="45" y1="74" x2="145" y2="74" stroke="#38e59d" strokeWidth="2" />
            <text x="26" y="78" fill="#38e59d" fontSize="14" fontFamily="var(--font-mono)" fontWeight="700">D</text>
            <line x1="68" y1="74" x2="68" y2="158" stroke="#f5b952" strokeWidth="2" />
            <line x1="68" y1="158" x2="88" y2="158" stroke="#f5b952" strokeWidth="2" />
            <NotGate x={88} y={158} stroke="#f5b952" />
            <line x1="118" y1="158" x2="145" y2="158" stroke="#f5b952" strokeWidth="2" />
            <line x1="45" y1="118" x2="145" y2="118" stroke="#5cd0c8" strokeWidth="2" />
            <text x="20" y="122" fill="#5cd0c8" fontSize="11" fontFamily="var(--font-mono)">CLK</text>
            <line x1="300" y1="78" x2="352" y2="78" stroke="#38e59d" strokeWidth="2.5" />
            <text x="358" y="82" fill="#38e59d" fontSize="13" fontFamily="var(--font-mono)">Qs</text>

            <line x1="400" y1="20" x2="400" y2="210" stroke="#294854" strokeWidth="1.5" strokeDasharray="4 4" />

            <text x="605" y="28" textAnchor="middle" fill="#38e59d" fontSize="14" fontFamily="var(--font-mono)" fontWeight="700">T Flip-Flop (J = K = T)</text>
            <rect x="545" y="48" width="155" height="140" rx="6" fill="#1f4f42" stroke="#38e59d" strokeWidth="2" />
            <text x="634" y="114" textAnchor="middle" fill="#eef6f4" fontSize="13" fontFamily="var(--font-mono)">MASTER-SLAVE</text>
            <text x="634" y="132" textAnchor="middle" fill="#b7d2cd" fontSize="11" fontFamily="var(--font-mono)">JK FF</text>
            <text x="557" y="78" fill="#38e59d" fontSize="12" fontFamily="var(--font-mono)">J</text>
            <text x="557" y="162" fill="#38e59d" fontSize="12" fontFamily="var(--font-mono)">K</text>
            <text x="557" y="122" fill="#5cd0c8" fontSize="11" fontFamily="var(--font-mono)">CLK</text>
            <line x1="445" y1="74" x2="545" y2="74" stroke="#38e59d" strokeWidth="2" />
            <line x1="478" y1="74" x2="478" y2="158" stroke="#38e59d" strokeWidth="2" />
            <line x1="478" y1="158" x2="545" y2="158" stroke="#38e59d" strokeWidth="2" />
            <text x="426" y="78" fill="#38e59d" fontSize="14" fontFamily="var(--font-mono)" fontWeight="700">T</text>
            <line x1="445" y1="118" x2="545" y2="118" stroke="#5cd0c8" strokeWidth="2" />
            <text x="420" y="122" fill="#5cd0c8" fontSize="11" fontFamily="var(--font-mono)">CLK</text>
            <line x1="700" y1="78" x2="752" y2="78" stroke="#38e59d" strokeWidth="2.5" />
            <text x="758" y="82" fill="#38e59d" fontSize="13" fontFamily="var(--font-mono)">Qs</text>
          </svg>
        ),
      },
    ];
  }

  if (expKey === 'exp-6') {
    return [
      {
        id: 'exp6-74192-diag',
        label: 'Part A · 74192 Mod-6 (2→7) & Mod-4 (8→5)',
        caption: 'Exact Manual Pages 41–42 Logic Diagrams: Preset P3..P0 is loaded asynchronously whenever decoded terminal+1 state drives LOAD̅ (Pin 11) LOW through the 7420 NAND gate.',
        takeaways: [
          'Mod-6 Up (2→7): Preset 0010 (2); state 8 (Q3=1, Q2=0, Q1=0, Q0=0) makes all four 7420 inputs 1 → LOAD̅=0 reloads 2.',
          'Mod-4 Down (8→5): Preset 1000 (8); state 4 (Q3=0, Q2=1, Q1=0, Q0=0) drives 7420 LOW → LOAD̅=0 reloads 8.',
        ],
        renderSvg: () => (
          <svg viewBox="0 0 840 300" role="img" aria-label="IC 74192 Mod-6 up and Mod-4 down presettable counter circuits" style={SVG_BOX_STYLE}>
            {/* Left: Mod-6 (2->7) */}
            <text x="200" y="24" textAnchor="middle" fill="#5cd0c8" fontSize="14" fontFamily="var(--font-mono)" fontWeight="700">
              Mod-6 Up Counter (2 → 7)
            </text>
            {[0, 0, 1, 0].map((bit, i) => (
              <g key={i}>
                <text x="48" y={62 + i * 26} fill="#f5b952" fontSize="12" fontFamily="var(--font-mono)">P{3 - i}={bit}</text>
                <line x1="92" y1={58 + i * 26} x2="132" y2={58 + i * 26} stroke="#f5b952" strokeWidth="2" />
              </g>
            ))}
            <rect x="132" y="42" width="132" height="122" rx="6" fill="#17333d" stroke="#5cd0c8" strokeWidth="2" />
            <text x="174" y="108" textAnchor="middle" fill="#eef6f4" fontSize="16" fontFamily="var(--font-mono)" fontWeight="700">74192</text>
            {['Q3 (p7)', 'Q2 (p6)', 'Q1 (p2)', 'Q0 (p3)'].map((lbl, i) => {
              const y = 58 + i * 26;
              return (
                <g key={lbl}>
                  <text x="256" y={y + 4} textAnchor="end" fill="#38e59d" fontSize="10" fontFamily="var(--font-mono)">{lbl}</text>
                  <line x1="264" y1={y} x2="352" y2={y} stroke="#38e59d" strokeWidth="2" />
                  <line x1={328 - i * 14} y1={y} x2={328 - i * 14} y2="188" stroke="#38e59d" strokeWidth="1.6" />
                </g>
              );
            })}
            {/* Decode 1000 -> NOT bubbles on Q2, Q1, Q0 into bottom NAND */}
            {[286, 300, 314].map((cx) => (
              <circle key={cx} cx={cx} cy="192" r="4" fill="#1b3a44" stroke="#f5b952" strokeWidth="2" />
            ))}
            <rect x="268" y="196" width="76" height="36" rx="18" fill="#17333d" stroke="#5cd0c8" strokeWidth="2" />
            <text x="306" y="218" textAnchor="middle" fill="#eef6f4" fontSize="11" fontFamily="var(--font-mono)">7420 NAND</text>
            <circle cx="306" cy="236" r="4" fill="#17333d" stroke="#5cd0c8" strokeWidth="2" />
            <path d="M 306 240 L 306 266 L 198 266 L 198 164" fill="none" stroke="#f5b952" strokeWidth="2" />
            <text x="204" y="182" fill="#f5b952" fontSize="11" fontFamily="var(--font-mono)">LOAD' (11)</text>

            {/* Divider */}
            <line x1="418" y1="20" x2="418" y2="282" stroke="#294854" strokeWidth="1.5" strokeDasharray="4 4" />

            {/* Right: Mod-4 Down (8->5) */}
            <text x="625" y="24" textAnchor="middle" fill="#38e59d" fontSize="14" fontFamily="var(--font-mono)" fontWeight="700">
              Mod-4 Down Counter (8 → 5)
            </text>
            {[1, 0, 0, 0].map((bit, i) => (
              <g key={i}>
                <text x="468" y={62 + i * 26} fill="#f5b952" fontSize="12" fontFamily="var(--font-mono)">P{3 - i}={bit}</text>
                <line x1="512" y1={58 + i * 26} x2="552" y2={58 + i * 26} stroke="#f5b952" strokeWidth="2" />
              </g>
            ))}
            <rect x="552" y="42" width="132" height="122" rx="6" fill="#1f4f42" stroke="#38e59d" strokeWidth="2" />
            <text x="594" y="108" textAnchor="middle" fill="#eef6f4" fontSize="16" fontFamily="var(--font-mono)" fontWeight="700">74192</text>
            {['Q3 (p7)', 'Q2 (p6)', 'Q1 (p2)', 'Q0 (p3)'].map((lbl, i) => {
              const y = 58 + i * 26;
              return (
                <g key={lbl}>
                  <text x="676" y={y + 4} textAnchor="end" fill="#38e59d" fontSize="10" fontFamily="var(--font-mono)">{lbl}</text>
                  <line x1="684" y1={y} x2="772" y2={y} stroke="#38e59d" strokeWidth="2" />
                  <line x1={748 - i * 14} y1={y} x2={748 - i * 14} y2="188" stroke="#38e59d" strokeWidth="1.6" />
                </g>
              );
            })}
            {/* Decode 0100 -> NOT bubbles on Q3, Q1, Q0 */}
            {[706, 720, 748].map((cx) => (
              <circle key={cx} cx={cx} cy="192" r="4" fill="#1b3a44" stroke="#f5b952" strokeWidth="2" />
            ))}
            <rect x="688" y="196" width="76" height="36" rx="18" fill="#17333d" stroke="#38e59d" strokeWidth="2" />
            <text x="726" y="218" textAnchor="middle" fill="#eef6f4" fontSize="11" fontFamily="var(--font-mono)">7420 NAND</text>
            <circle cx="726" cy="236" r="4" fill="#17333d" stroke="#38e59d" strokeWidth="2" />
            <path d="M 726 240 L 726 266 L 618 266 L 618 164" fill="none" stroke="#f5b952" strokeWidth="2" />
            <text x="624" y="182" fill="#f5b952" fontSize="11" fontFamily="var(--font-mono)">LOAD' (11)</text>
          </svg>
        ),
      },
      {
        id: 'exp6-usr-diag',
        label: 'Part B · Universal Shift Register & Ring/Johnson',
        caption: 'Manual Page 15 Observation Sheet Diagram: 4 D Flip-Flops fed by 4:1 MUXes for SISO, SIPO, PISO, PIPO, Ring (Q0→D3), and Johnson (Q0′→D3) modes.',
        takeaways: [
          'Mode S1,S0 = 00 Hold | 01 Shift Right (Serial In at MSB) | 10 Shift Left (Serial In at LSB) | 11 Parallel Load (P3..P0).',
          'Standard Ring Counter: Q0 feeds back to D3 (4 unique states). Johnson Counter: Q0′ feeds back to D3 (8 unique states).',
        ],
        renderSvg: () => (
          <svg viewBox="0 0 820 300" role="img" aria-label="Universal Shift Register 4 D-FF and 4-to-1 MUX circuit diagram" style={SVG_BOX_STYLE}>
            {[0, 1, 2, 3].map((idx) => {
              const x = 90 + idx * 175;
              const bit = 3 - idx;
              return (
                <g key={bit}>
                  {/* Output Q_bit */}
                  <line x1={x + 55} y1="30" x2={x + 55} y2="62" stroke="#38e59d" strokeWidth="2" />
                  <text x={x + 55} y="22" textAnchor="middle" fill="#38e59d" fontSize="13" fontFamily="var(--font-mono)" fontWeight="700">Q{bit}</text>

                  {/* D-Flip-Flop */}
                  <rect x={x} y="62" width="110" height="72" rx="6" fill="#17333d" stroke="#5cd0c8" strokeWidth="2" />
                  <text x={x + 55} y="90" textAnchor="middle" fill="#eef6f4" fontSize="13" fontFamily="var(--font-mono)" fontWeight="700">D-FF</text>
                  <text x={x + 14} y="114" fill="#b7d2cd" fontSize="11" fontFamily="var(--font-mono)">►CLK</text>
                  <text x={x + 86} y="114" fill="#89a8a3" fontSize="11" fontFamily="var(--font-mono)">Q{bit}′</text>

                  {/* D wire up from 4:1 MUX */}
                  <line x1={x + 55} y1="134" x2={x + 55} y2="162" stroke="#5cd0c8" strokeWidth="2" />

                  {/* 4:1 MUX */}
                  <rect x={x} y="162" width="110" height="58" rx="6" fill="#1f4f42" stroke="#38e59d" strokeWidth="2" />
                  <text x={x + 55} y="186" textAnchor="middle" fill="#eef6f4" fontSize="12" fontFamily="var(--font-mono)" fontWeight="700">4:1 MUX</text>
                  <text x={x + 55} y="206" textAnchor="middle" fill="#b7d2cd" fontSize="10" fontFamily="var(--font-mono)">0:H 1:R 2:L 3:P{bit}</text>

                  {/* Parallel input P_bit */}
                  <line x1={x + 75} y1="220" x2={x + 75} y2="244" stroke="#f5b952" strokeWidth="2" />
                  <text x={x + 75} y="258" textAnchor="middle" fill="#f5b952" fontSize="12" fontFamily="var(--font-mono)">P{bit}</text>

                  {/* Shift right link to next stage */}
                  {idx < 3 && (
                    <path d={`M ${x + 55} 45 L ${x + 142} 45 L ${x + 142} 228 L ${x + 205} 228 L ${x + 205} 220`} fill="none" stroke="#9fe0b5" strokeWidth="1.5" strokeDasharray="3 3" />
                  )}
                </g>
              );
            })}
            <text x="410" y="284" textAnchor="middle" fill="#9fe0b5" fontSize="11.5" fontFamily="var(--font-mono)">
              Common Clock (►CLK) &amp; Mode Select (S1, S0) · Ring: Q0 → D3 · Johnson: Q0′ → D3
            </text>
          </svg>
        ),
      },
    ];
  }

  if (expKey === 'exp-7') {
    return [
      {
        id: 'exp7-decade-diag',
        label: 'Part A · Mod-10 Synchronous Decade Counter',
        caption: 'Manual Page 48 Logic Diagram & State Ring: Common Clock triggers 4 JK Flip-Flops (0000 → 1001 → 0000) via J0=K0=1, J1=Q3′Q0, K1=Q0, J2=K2=Q1Q0, J3=Q2Q1Q0, K3=Q0.',
        takeaways: [
          'FF0 (Q0): J0 = K0 = Logic 1 (toggles on every clock).',
          'FF1 (Q1): J1 = Q3̅ · Q0 (AND gate blocks Q1 on count 9→0), K1 = Q0 (or Q3̅·Q0).',
          'FF2 (Q2): J2 = K2 = Q1 · Q0.  FF3 (Q3): J3 = (Q1·Q0) · Q2, K3 = Q0 (resets Q3 from 9 back to 0).',
        ],
        renderSvg: () => (
          <svg viewBox="0 0 820 270" role="img" aria-label="Synchronous Mod-10 Decade Counter 4 JK flip-flop schematic" style={SVG_BOX_STYLE}>
            {/* Shared Clock line along bottom */}
            <line x1="40" y1="220" x2="770" y2="220" stroke="#f5b952" strokeWidth="2.5" />
            <text x="24" y="224" fill="#f5b952" fontSize="12" fontFamily="var(--font-mono)" fontWeight="700">CLK</text>
            <text x="72" y="42" fill="#38e59d" fontSize="12" fontFamily="var(--font-mono)" fontWeight="700">Logic 1</text>

            {[
              { lbl: 'FF0', q: 'Q0', j: 'J0 = 1', k: 'K0 = 1' },
              { lbl: 'FF1', q: 'Q1', j: 'J1 = Q3′·Q0', k: 'K1 = Q0' },
              { lbl: 'FF2', q: 'Q2', j: 'J2 = Q1·Q0', k: 'K2 = Q1·Q0' },
              { lbl: 'FF3', q: 'Q3', j: 'J3 = Q2·Q1·Q0', k: 'K3 = Q0' },
            ].map((ff, idx) => {
              const x = 95 + idx * 180;
              return (
                <g key={ff.lbl}>
                  <rect x={x} y="66" width="128" height="122" rx="6" fill="#17333d" stroke="#5cd0c8" strokeWidth="2" />
                  <text x={x + 64} y="92" textAnchor="middle" fill="#eef6f4" fontSize="14" fontFamily="var(--font-mono)" fontWeight="700">{ff.lbl} ({ff.q})</text>
                  <text x={x + 64} y="120" textAnchor="middle" fill="#38e59d" fontSize="11" fontFamily="var(--font-mono)">{ff.j}</text>
                  <text x={x + 64} y="148" textAnchor="middle" fill="#5cd0c8" fontSize="11" fontFamily="var(--font-mono)">{ff.k}</text>
                  <text x={x + 64} y="176" textAnchor="middle" fill="#f5b952" fontSize="10" fontFamily="var(--font-mono)">►CLK</text>
                  <line x1={x + 64} y1="188" x2={x + 64} y2="220" stroke="#f5b952" strokeWidth="2" />
                  <circle cx={x + 64} cy="220" r="3.5" fill="#f5b952" />
                  <line x1={x + 64} y1="66" x2={x + 64} y2="40" stroke="#38e59d" strokeWidth="2" />
                  <text x={x + 64} y="32" textAnchor="middle" fill="#38e59d" fontSize="13" fontFamily="var(--font-mono)" fontWeight="700">{ff.q}</text>
                </g>
              );
            })}
            <text x="410" y="252" textAnchor="middle" fill="#b7d2cd" fontSize="12" fontFamily="var(--font-mono)">
              State Sequence: 0000 → 0001 → 0010 → 0011 → 0100 → 0101 → 0110 → 0111 → 1000 → 1001 → 0000
            </text>
          </svg>
        ),
      },
      {
        id: 'exp7-lockout-diag',
        label: 'Part B · Self-Correcting 4→6→7→3→1 Counter',
        caption: 'Manual Pages 48–49 State Diagram & 3-Flip-Flop Gate Circuit: Unused states 0, 2, 5 are forced directly to 1, 3, 6 via J2=Q1′Q0, K2=Q1Q0, J1=Q2, K1=Q2′Q0, J0=Q2′+Q1, K0=Q1′.',
        takeaways: [
          'Valid 5-state loop: 4 (100) → 6 (110) → 7 (111) → 3 (011) → 1 (001) → 4 (100).',
          'Unused state recovery: 5 → 6, 2 → 3, 0 → 1 (dashed orange arrows) guarantees lock-out never happens.',
        ],
        renderSvg: () => (
          <svg viewBox="0 0 820 350" role="img" aria-label="Self-correcting 4-6-7-3-1 synchronous counter state diagram and JK equations" style={SVG_BOX_STYLE}>
            {/* Top half: State transition diagram */}
            {[
              { n: '4 (100)', x: 100, y: 120 },
              { n: '6 (110)', x: 255, y: 120 },
              { n: '7 (111)', x: 410, y: 120 },
              { n: '3 (011)', x: 565, y: 120 },
              { n: '1 (001)', x: 710, y: 120 },
            ].map((node, idx, arr) => (
              <g key={node.n}>
                <rect x={node.x - 45} y={node.y - 20} width="90" height="40" rx="20" fill="#1f4f42" stroke="#38e59d" strokeWidth="2.5" />
                <text x={node.x} y={node.y + 5} textAnchor="middle" fill="#eef6f4" fontSize="13" fontFamily="var(--font-mono)" fontWeight="700">{node.n}</text>
                {idx < arr.length - 1 && (
                  <g>
                    <line x1={node.x + 45} y1={node.y} x2={arr[idx + 1].x - 51} y2={node.y} stroke="#38e59d" strokeWidth="2.5" />
                    <polygon points={`${arr[idx + 1].x - 53},${node.y - 5} ${arr[idx + 1].x - 45},${node.y} ${arr[idx + 1].x - 53},${node.y + 5}`} fill="#38e59d" />
                  </g>
                )}
              </g>
            ))}
            <path d="M 710 140 L 710 178 L 100 178 L 100 146" fill="none" stroke="#38e59d" strokeWidth="2.5" />
            <polygon points="95,148 100,140 105,148" fill="#38e59d" />
            <text x="405" y="170" textAnchor="middle" fill="#9fe0b5" fontSize="11" fontFamily="var(--font-mono)">1 wraps back → 4</text>

            {[
              { n: '5 → 6', x: 255, y: 46 },
              { n: '2 → 3', x: 565, y: 46 },
              { n: '0 → 1', x: 710, y: 46 },
            ].map((u) => (
              <g key={u.n}>
                <rect x={u.x - 40} y={u.y - 18} width="80" height="36" rx="18" fill="#2b2210" stroke="#f5b952" strokeWidth="2" />
                <text x={u.x} y={u.y + 5} textAnchor="middle" fill="#f5d88a" fontSize="13" fontFamily="var(--font-mono)" fontWeight="700">{u.n}</text>
                <line x1={u.x} y1={u.y + 18} x2={u.x} y2="94" stroke="#f5b952" strokeWidth="2" strokeDasharray="4 3" />
                <polygon points={`${u.x - 5},92 ${u.x},100 ${u.x + 5},92`} fill="#f5b952" />
              </g>
            ))}

            {/* Bottom half: 3 JK FFs (FF2, FF1, FF0) */}
            {[
              { lbl: 'FF2 (Q2)', j: 'J2 = Q1′ · Q0 (AND)', k: 'K2 = Q1 · Q0 (AND)' },
              { lbl: 'FF1 (Q1)', j: 'J1 = Q2 (Direct)', k: 'K1 = Q2′ · Q0 (AND)' },
              { lbl: 'FF0 (Q0)', j: 'J0 = Q2′ + Q1 (OR)', k: 'K0 = Q1′ (NOT)' },
            ].map((ff, idx) => {
              const x = 90 + idx * 235;
              return (
                <g key={ff.lbl}>
                  <rect x={x} y="202" width="175" height="96" rx="6" fill="#17333d" stroke="#5cd0c8" strokeWidth="2" />
                  <text x={x + 87} y="226" textAnchor="middle" fill="#eef6f4" fontSize="13" fontFamily="var(--font-mono)" fontWeight="700">{ff.lbl}</text>
                  <text x={x + 87} y="252" textAnchor="middle" fill="#38e59d" fontSize="11.5" fontFamily="var(--font-mono)">{ff.j}</text>
                  <text x={x + 87} y="276" textAnchor="middle" fill="#5cd0c8" fontSize="11.5" fontFamily="var(--font-mono)">{ff.k}</text>
                </g>
              );
            })}
            <text x="410" y="330" textAnchor="middle" fill="#f5b952" fontSize="12" fontFamily="var(--font-mono)">
              Common Synchronous Clock drives FF2, FF1, and FF0
            </text>
          </svg>
        ),
      },
    ];
  }

  if (expKey === 'exp-8-10') {
    return [
      {
        id: 'exp8-cpu-diag',
        label: '4-Bit Multiple Bus CPU Organization (PDF Page 50)',
        caption: 'Combined Experiments 8, 9 & 10: Harvard & Multiple Bus Architecture (BUS-A, BUS-B, BUS-C) connecting Registers (R0–R7), ALU, PC, Program Memory, and Instruction Decoder & Control.',
        takeaways: [
          'Exp 8 (ALU & Register File): BUS-A & BUS-B feed operands to the ALU; results write back to Registers (R0–R7) over BUS-C.',
          'Exp 9 (Memory & Control Unit): PC addresses Program Memory (ROM) → Instruction Register → Instruction Decoder & Control Unit.',
          'Exp 10 (Programs 1–4): Executes MOV, ADD, SUB, AND, XOR, NOT instructions step-by-step in CPU.circ.',
        ],
        renderSvg: () => (
          <svg viewBox="0 0 840 355" role="img" aria-label="Multiple Bus CPU organization diagram matching PDF page 50 and CPU.circ" style={SVG_BOX_STYLE}>
            {/* Three Vertical Buses: BUS-A, BUS-B, BUS-C */}
            <rect x="200" y="34" width="16" height="162" rx="3" fill="#1b3a44" stroke="#5cd0c8" strokeWidth="2" />
            <text x="208" y="22" textAnchor="middle" fill="#5cd0c8" fontSize="11" fontFamily="var(--font-mono)" fontWeight="700">BUS-A</text>

            <rect x="262" y="34" width="16" height="162" rx="3" fill="#1b3a44" stroke="#5cd0c8" strokeWidth="2" />
            <text x="270" y="22" textAnchor="middle" fill="#5cd0c8" fontSize="11" fontFamily="var(--font-mono)" fontWeight="700">BUS-B</text>

            <rect x="655" y="34" width="16" height="162" rx="3" fill="#1b3a44" stroke="#38e59d" strokeWidth="2" />
            <text x="663" y="22" textAnchor="middle" fill="#38e59d" fontSize="11" fontFamily="var(--font-mono)" fontWeight="700">BUS-C</text>

            {/* Registers Bank */}
            <rect x="355" y="38" width="225" height="62" rx="6" fill="#1f4f42" stroke="#38e59d" strokeWidth="2" />
            <text x="467" y="65" textAnchor="middle" fill="#eef6f4" fontSize="14" fontFamily="var(--font-mono)" fontWeight="700">Registers (R0–R7)</text>
            <text x="467" y="85" textAnchor="middle" fill="#9fe0b5" fontSize="11" fontFamily="var(--font-mono)">Dual Read (A,B) · Write (C)</text>

            {/* Bidirectional/directional arrows between Regs and Buses */}
            {/* Regs -> BUS-A */}
            <line x1="222" y1="56" x2="355" y2="56" stroke="#5cd0c8" strokeWidth="2" />
            <polygon points="224,51 216,56 224,61" fill="#5cd0c8" />
            {/* Regs -> BUS-B */}
            <line x1="284" y1="78" x2="355" y2="78" stroke="#5cd0c8" strokeWidth="2" />
            <polygon points="286,73 278,78 286,83" fill="#5cd0c8" />
            {/* BUS-C -> Regs */}
            <line x1="586" y1="68" x2="655" y2="68" stroke="#38e59d" strokeWidth="2" />
            <polygon points="588,63 580,68 588,73" fill="#38e59d" />

            {/* 4-Bit ALU Box */}
            <rect x="395" y="118" width="168" height="68" rx="6" fill="#17333d" stroke="#38e59d" strokeWidth="2.5" />
            <text x="479" y="147" textAnchor="middle" fill="#eef6f4" fontSize="16" fontFamily="var(--font-mono)" fontWeight="700">4-Bit ALU</text>
            <text x="479" y="168" textAnchor="middle" fill="#5cd0c8" fontSize="11" fontFamily="var(--font-mono)">ADD, SUB, AND, OR, XOR</text>

            {/* BUS-A -> ALU, BUS-B -> ALU, ALU -> BUS-C */}
            <line x1="216" y1="138" x2="389" y2="138" stroke="#5cd0c8" strokeWidth="2" />
            <polygon points="387,133 395,138 387,143" fill="#5cd0c8" />
            <line x1="278" y1="162" x2="389" y2="162" stroke="#5cd0c8" strokeWidth="2" />
            <polygon points="387,157 395,162 387,167" fill="#5cd0c8" />
            <line x1="563" y1="152" x2="649" y2="152" stroke="#38e59d" strokeWidth="2.5" />
            <polygon points="647,147 655,152 647,157" fill="#38e59d" />

            {/* Bottom Fetch-Decode-Control Chain */}
            {/* PC */}
            <rect x="36" y="232" width="128" height="64" rx="6" fill="#17333d" stroke="#5cd0c8" strokeWidth="2" />
            <text x="100" y="260" textAnchor="middle" fill="#eef6f4" fontSize="13" fontFamily="var(--font-mono)" fontWeight="700">PC (256 Loc)</text>
            <text x="100" y="280" textAnchor="middle" fill="#b7d2cd" fontSize="10" fontFamily="var(--font-mono)">Program Counter</text>

            {/* PC -> Program Memory */}
            <line x1="164" y1="264" x2="196" y2="264" stroke="#5cd0c8" strokeWidth="2" />
            <polygon points="194,259 202,264 194,269" fill="#5cd0c8" />

            {/* Program Memory */}
            <rect x="202" y="232" width="166" height="64" rx="6" fill="#17333d" stroke="#5cd0c8" strokeWidth="2" />
            <text x="285" y="260" textAnchor="middle" fill="#eef6f4" fontSize="13" fontFamily="var(--font-mono)" fontWeight="700">Program Memory</text>
            <text x="285" y="280" textAnchor="middle" fill="#b7d2cd" fontSize="10" fontFamily="var(--font-mono)">1024 × 16-bit ROM</text>

            {/* Program Memory -> Instruction Register */}
            <line x1="368" y1="280" x2="404" y2="280" stroke="#f5b952" strokeWidth="2" />
            <polygon points="402,275 410,280 402,285" fill="#f5b952" />

            {/* Instruction Register (Wide box so wording fits completely inside) */}
            <rect x="410" y="262" width="225" height="36" rx="6" fill="#17333d" stroke="#f5b952" strokeWidth="2" />
            <text x="522" y="284" textAnchor="middle" fill="#eef6f4" fontSize="11" fontFamily="var(--font-mono)" fontWeight="700">
              Instruction Register (16-bit)
            </text>

            {/* Upward arrow: Instruction Register -> Decoder & Control */}
            <line x1="522" y1="262" x2="522" y2="246" stroke="#f5b952" strokeWidth="2" />
            <polygon points="517,248 522,240 527,248" fill="#f5b952" />

            {/* Decoder & Control Box */}
            <rect x="410" y="200" width="225" height="40" rx="6" fill="#2b2210" stroke="#f5b952" strokeWidth="2" />
            <text x="522" y="224" textAnchor="middle" fill="#f5d88a" fontSize="12" fontFamily="var(--font-mono)" fontWeight="700">
              Decoder &amp; Control Unit
            </text>

            {/* Solid Connected Control Lines from Decoder & Control to ALU, Registers, BUS-C, and PC */}
            {/* Control -> ALU (bottom) */}
            <line x1="479" y1="200" x2="479" y2="192" stroke="#f5b952" strokeWidth="2" />
            <polygon points="474,194 479,186 484,194" fill="#f5b952" />

            {/* Control bus out right to Registers & BUS-C */}
            <line x1="635" y1="220" x2="725" y2="220" stroke="#f5b952" strokeWidth="2" />
            <circle cx="725" cy="220" r="3.5" fill="#f5b952" />
            {/* Up to Registers (side at y=68 -> bottom right y=92) */}
            <line x1="725" y1="220" x2="725" y2="90" stroke="#f5b952" strokeWidth="2" />
            <line x1="725" y1="90" x2="586" y2="90" stroke="#f5b952" strokeWidth="2" />
            <polygon points="588,85 580,90 588,95" fill="#f5b952" />
            {/* Tap into BUS-C */}
            <line x1="725" y1="176" x2="677" y2="176" stroke="#f5b952" strokeWidth="2" />
            <polygon points="679,171 671,176 679,181" fill="#f5b952" />

            <text x="736" y="138" fill="#f5b952" fontSize="10.5" fontFamily="var(--font-mono)" fontWeight="700">Control</text>
            <text x="736" y="154" fill="#f5b952" fontSize="10.5" fontFamily="var(--font-mono)">Signals:</text>
            <text x="736" y="170" fill="#b7d2cd" fontSize="10" fontFamily="var(--font-mono)">ALU, Regs,</text>
            <text x="736" y="185" fill="#b7d2cd" fontSize="10" fontFamily="var(--font-mono)">Bus &amp; PC</text>

            {/* Control down & left to PC (Inc / Branch) */}
            <path d="M 725 220 L 725 322 L 100 322 L 100 302" fill="none" stroke="#f5b952" strokeWidth="2" />
            <polygon points="95,304 100,296 105,304" fill="#f5b952" />
            <text x="412" y="340" textAnchor="middle" fill="#f5b952" fontSize="10.5" fontFamily="var(--font-mono)">
              Control Feedback to PC (Next / Branch), ALU Opcode &amp; Register Write-Enable
            </text>
          </svg>
        ),
      },
    ];
  }

  return [];
}

export function ExperimentDiagrams({ expKey }: { expKey: string }) {
  const tabs = getExperimentTabs(expKey);
  const [activeTabId, setActiveTabId] = useState<string>(tabs[0]?.id ?? '');

  useEffect(() => {
    setActiveTabId(getExperimentTabs(expKey)[0]?.id ?? '');
  }, [expKey]);

  if (expKey === 'exp-1') {
    return (
      <section className="card">
        <p className="eyebrow">CIRCUIT DIAGRAM &amp; WORKING PRINCIPLE · EXP 01</p>
        <h2 style={{ marginTop: 0 }}>Interactive Excess-3 Adder / Subtractor Circuit</h2>
        <Exp1AdderDiagram />
      </section>
    );
  }

  if (tabs.length === 0) return null;
  const activeTab = tabs.find((t) => t.id === activeTabId) ?? tabs[0];

  return (
    <section className="card">
      <div className="controls" style={{ justifyContent: 'space-between', marginBottom: 8 }}>
        <div>
          <p className="eyebrow">CIRCUIT DIAGRAMS &amp; HOW IT WORKS</p>
          <h2 style={{ margin: 0 }}>{activeTab.label}</h2>
        </div>
        {tabs.length > 1 && (
          <div className="pill-row">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                className={`filter-pill ${tab.id === activeTab.id ? 'active' : ''}`}
                onClick={() => setActiveTabId(tab.id)}
              >
                {tab.label}
              </button>
            ))}
          </div>
        )}
      </div>

      <p style={{ marginBottom: 10 }}>{activeTab.caption}</p>

      {activeTab.renderSvg()}

      <div className="notice" style={{ marginTop: 12 }}>
        <strong>How to understand this circuit:</strong>
        <ul style={{ margin: '6px 0 0', paddingLeft: 20, fontSize: 13.5 }}>
          {activeTab.takeaways.map((item) => (
            <li key={item} style={{ marginBottom: 4 }}>
              {item}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
