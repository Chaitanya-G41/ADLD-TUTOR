import { useEffect, useState, type ReactNode } from 'react';

interface DiagramTab {
  id: string;
  label: string;
  caption: string;
  takeaways: string[];
  renderSvg: () => ReactNode;
}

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
        viewBox="0 0 760 330"
        role="img"
        aria-label="Circuit diagram of IC 7483 4-bit parallel adder and subtractor with IC 7486 XOR gates"
        style={{
          width: '100%',
          height: 'auto',
          background: 'var(--bench-bg)',
          borderRadius: 10,
          border: '1px solid var(--bench-border)',
          display: 'block',
        }}
      >
        {/* Top operand labels */}
        <text x="58" y="28" fill="#eef6f4" fontSize="13" fontFamily="var(--font-mono)" fontWeight="700">
          {subMode ? '0011 (on B)' : 'B3..B0 (BCD)'}
        </text>
        {[255, 330, 405, 480].map((x, idx) => {
          const bit = 3 - idx;
          const pinIn = [1, 4, 9, 13][idx];
          const pinOut = [3, 6, 8, 11][idx];
          return (
            <g key={bit}>
              <text x={x - 8} y="32" fill="#b7d2cd" fontSize="12" fontFamily="var(--font-mono)">
                B{bit}
              </text>
              <line x1={x} y1="38" x2={x} y2="75" stroke="#b7d2cd" strokeWidth="2" />
              <text x={x - 14} y="68" fill="#89a8a3" fontSize="10" fontFamily="var(--font-mono)">
                p{pinIn}
              </text>
              {/* XOR Gate shape */}
              <path
                d={`M ${x - 18} 76 Q ${x} 86 ${x + 18} 76 L ${x + 14} 110 Q ${x} 122 ${x} 122 Q ${x} 122 ${x - 14} 110 Z`}
                fill="#1b3a44"
                stroke={wireAccent}
                strokeWidth="2"
              />
              <path
                d={`M ${x - 18} 70 Q ${x} 80 ${x + 18} 70`}
                fill="none"
                stroke={wireAccent}
                strokeWidth="2"
              />
              <line x1={x + 8} y1="60" x2={x + 8} y2="75" stroke={wireAccent} strokeWidth="2" />
              {/* Wire down to 7483 */}
              <line x1={x} y1="122" x2={x} y2="165" stroke={wireAccent} strokeWidth="2" />
              <text x={x + 5} y="140" fill="#89a8a3" fontSize="10" fontFamily="var(--font-mono)">
                p{pinOut}
              </text>
              <text x={x - 12} y="156" fill={wireAccent} fontSize="11" fontFamily="var(--font-mono)">
                {subMode ? `B${bit}'` : `B${bit}`}
              </text>
            </g>
          );
        })}

        {/* Shared Control line Cin */}
        <line x1="263" y1="60" x2="625" y2="60" stroke={wireAccent} strokeWidth="2.5" />
        <line x1="625" y1="60" x2="625" y2="205" stroke={wireAccent} strokeWidth="2.5" />
        <line x1="560" y1="205" x2="625" y2="205" stroke={wireAccent} strokeWidth="2.5" />
        <circle cx="625" cy="135" r="4" fill={wireAccent} />
        <text x="635" y="130" fill={wireAccent} fontSize="13" fontFamily="var(--font-mono)" fontWeight="700">
          Cin = {subMode ? '1 (Sub)' : '0 (Add)'}
        </text>
        <text x="635" y="148" fill="#b7d2cd" fontSize="11" fontFamily="var(--font-mono)">
          {subMode ? 'XOR inverts B + 1' : 'XOR passes B as-is'}
        </text>

        {/* A3..A0 inputs into 7483 */}
        <text x="72" y="118" fill="#eef6f4" fontSize="12" fontFamily="var(--font-mono)" fontWeight="700">
          {subMode ? 'A3..A0 (Excess-3)' : 'A3..A0 = 0011 (3)'}
        </text>
        {[82, 120, 158, 196].map((x, idx) => (
          <g key={idx}>
            <text x={x - 8} y="138" fill="#b7d2cd" fontSize="11" fontFamily="var(--font-mono)">
              A{3 - idx}
            </text>
            <line x1={x} y1="143" x2={x} y2="165" stroke="#5cd0c8" strokeWidth="2" />
          </g>
        ))}

        {/* IC 7483 Block */}
        <rect x="65" y="165" width="495" height="92" rx="8" fill="#17333d" stroke="#5cd0c8" strokeWidth="2.5" />
        <text x="312" y="216" textAnchor="middle" fill="#eef6f4" fontSize="20" fontFamily="var(--font-mono)" fontWeight="700">
          IC 7483 (4-Bit Parallel Adder)
        </text>
        <text x="82" y="182" fill="#9fe0b5" fontSize="10" fontFamily="var(--font-mono)">p1(A3) p3(A2) p8(A1) p10(A0)</text>
        <text x="275" y="182" fill={wireAccent} fontSize="10" fontFamily="var(--font-mono)">p16(B3) p4(B2) p7(B1) p11(B0)</text>
        <text x="515" y="209" fill={wireAccent} fontSize="11" fontFamily="var(--font-mono)">Pin13 Cin</text>

        {/* Power pins */}
        <line x1="25" y1="192" x2="65" y2="192" stroke="#f5b952" strokeWidth="2" />
        <text x="12" y="187" fill="#f5b952" fontSize="11" fontFamily="var(--font-mono)">Vcc(5)</text>
        <line x1="25" y1="230" x2="65" y2="230" stroke="#b7d2cd" strokeWidth="2" />
        <text x="10" y="225" fill="#b7d2cd" fontSize="11" fontFamily="var(--font-mono)">GND(12)</text>

        {/* Outputs Cout + S3..S0 */}
        <line x1="120" y1="257" x2="120" y2="295" stroke="#5cd0c8" strokeWidth="2.5" />
        <text x="95" y="314" fill="#5cd0c8" fontSize="12" fontFamily="var(--font-mono)" fontWeight="700">
          Cout (p14)
        </text>

        {[245, 315, 385, 455].map((x, idx) => {
          const pin = [15, 2, 6, 9][idx];
          return (
            <g key={idx}>
              <line x1={x} y1="257" x2={x} y2="295" stroke="#38e59d" strokeWidth="2.5" />
              <text x={x - 20} y="314" fill="#38e59d" fontSize="12" fontFamily="var(--font-mono)" fontWeight="700">
                S{3 - idx}(p{pin})
              </text>
            </g>
          );
        })}
      </svg>

      <div className="notice" style={{ marginTop: 10 }}>
        <p style={{ margin: 0, fontSize: 13.5 }}>
          <strong>How to understand it:</strong>{' '}
          {subMode
            ? 'With Cin = 1, every 7486 XOR gate acts as an inverter (B ⊕ 1 = B′). Feeding Cin = 1 into pin 13 adds +1, creating exact 2s complement subtraction (A + B′ + 1 = A − B). Remember Cout is inverted for borrow: Cout = 1 means positive/no borrow; Cout = 0 means negative result (take 2s complement to find magnitude).'
            : 'With Cin = 0, every 7486 XOR gate acts as a buffer (B ⊕ 0 = B). Hardwiring A3..A0 = 0011 adds +3 in binary to any BCD digit B3..B0, directly producing Excess-3 code at S3..S0.'}
        </p>
      </div>
    </div>
  );
}

function getExperimentTabs(expKey: string): DiagramTab[] {
  if (expKey === 'exp-2') {
    return [
      {
        id: 'exp2-fa',
        label: 'Part A · Full Adder (IC 74153)',
        caption: 'Dual 4:1 MUX IC 74153 realizes both Sum (MUX A) and Carry (MUX B) simultaneously using shared select pins S1=A and S0=B.',
        takeaways: [
          'Select lines S1 (Pin 2) ← A, S0 (Pin 14) ← B; active-LOW enables Ea′ (Pin 1) & Eb′ (Pin 15) tied to GND.',
          'IC 7404 NOT gate produces C′ for Sum data pins: I0a(p6)=C, I1a(p5)=C′, I2a(p4)=C′, I3a(p3)=C → Ya(p7)=Sum.',
          'Carry MUX B data pins: I0b(p10)=0, I1b(p11)=C, I2b(p12)=C, I3b(p13)=1 → Yb(p9)=Carry.',
        ],
        renderSvg: () => (
          <svg
            viewBox="0 0 760 320"
            role="img"
            aria-label="Full Adder logic diagram using IC 74153 Dual 4-to-1 Multiplexer"
            style={{ width: '100%', height: 'auto', background: 'var(--bench-bg)', borderRadius: 10, border: '1px solid var(--bench-border)', display: 'block' }}
          >
            {/* 74153 IC Box */}
            <rect x="290" y="30" width="210" height="255" rx="8" fill="#17333d" stroke="#5cd0c8" strokeWidth="2.5" />
            <text x="395" y="155" textAnchor="middle" fill="#eef6f4" fontSize="22" fontFamily="var(--font-mono)" fontWeight="700">
              IC 74153
            </text>
            <text x="395" y="176" textAnchor="middle" fill="#b7d2cd" fontSize="11" fontFamily="var(--font-mono)">
              Dual 4:1 MUX (Vcc=16, GND=8)
            </text>

            {/* C and 7404 Inverter */}
            <text x="24" y="88" fill="#38e59d" fontSize="13" fontFamily="var(--font-mono)" fontWeight="700">C</text>
            <line x1="42" y1="84" x2="105" y2="84" stroke="#38e59d" strokeWidth="2" />
            <polygon points="105,69 105,99 138,84" fill="#1b3a44" stroke="#5cd0c8" strokeWidth="2" />
            <circle cx="143" cy="84" r="4" fill="#1b3a44" stroke="#5cd0c8" strokeWidth="2" />
            <text x="115" y="114" fill="#b7d2cd" fontSize="10" fontFamily="var(--font-mono)">7404 (C′)</text>
            <line x1="147" y1="84" x2="290" y2="84" stroke="#f5b952" strokeWidth="2" />
            <line x1="210" y1="84" x2="210" y2="104" stroke="#f5b952" strokeWidth="2" />
            <line x1="210" y1="104" x2="290" y2="104" stroke="#f5b952" strokeWidth="2" />

            {/* C bus to I3a, I0a, I1b, I2b */}
            <line x1="75" y1="60" x2="290" y2="60" stroke="#38e59d" strokeWidth="2" />
            <line x1="75" y1="60" x2="75" y2="210" stroke="#38e59d" strokeWidth="2" />
            <line x1="75" y1="124" x2="290" y2="124" stroke="#38e59d" strokeWidth="2" />
            <line x1="75" y1="190" x2="290" y2="190" stroke="#38e59d" strokeWidth="2" />
            <line x1="75" y1="210" x2="290" y2="210" stroke="#38e59d" strokeWidth="2" />

            {/* Select lines B, A */}
            <text x="180" y="149" fill="#5cd0c8" fontSize="12" fontFamily="var(--font-mono)" fontWeight="700">B → S0(p14)</text>
            <line x1="262" y1="145" x2="290" y2="145" stroke="#5cd0c8" strokeWidth="2" />
            <text x="180" y="169" fill="#5cd0c8" fontSize="12" fontFamily="var(--font-mono)" fontWeight="700">A → S1(p2)</text>
            <line x1="262" y1="165" x2="290" y2="165" stroke="#5cd0c8" strokeWidth="2" />

            {/* Logic 1 & Logic 0 for Carry MUX B */}
            <text x="190" y="238" fill="#9fe0b5" fontSize="11" fontFamily="var(--font-mono)">Logic 1 → I3b(p13)</text>
            <line x1="275" y1="234" x2="290" y2="234" stroke="#9fe0b5" strokeWidth="2" />
            <text x="190" y="260" fill="#b7d2cd" fontSize="11" fontFamily="var(--font-mono)">Logic 0 → I0b(p10)</text>
            <line x1="275" y1="256" x2="290" y2="256" stroke="#b7d2cd" strokeWidth="2" />

            {/* Pin labels inside left of 74153 */}
            <text x="298" y="64" fill="#eef6f4" fontSize="11" fontFamily="var(--font-mono)">I3a(3)=C</text>
            <text x="298" y="88" fill="#f5b952" fontSize="11" fontFamily="var(--font-mono)">I2a(4)=C′</text>
            <text x="298" y="108" fill="#f5b952" fontSize="11" fontFamily="var(--font-mono)">I1a(5)=C′</text>
            <text x="298" y="128" fill="#eef6f4" fontSize="11" fontFamily="var(--font-mono)">I0a(6)=C</text>
            <text x="298" y="194" fill="#eef6f4" fontSize="11" fontFamily="var(--font-mono)">I2b(12)=C</text>
            <text x="298" y="214" fill="#eef6f4" fontSize="11" fontFamily="var(--font-mono)">I1b(11)=C</text>

            {/* Right Outputs */}
            <line x1="500" y1="95" x2="640" y2="95" stroke="#38e59d" strokeWidth="2.5" />
            <text x="515" y="89" fill="#b7d2cd" fontSize="11" fontFamily="var(--font-mono)">Ya (Pin 7)</text>
            <text x="648" y="100" fill="#38e59d" fontSize="15" fontFamily="var(--font-mono)" fontWeight="700">SUM</text>

            <line x1="500" y1="215" x2="640" y2="215" stroke="#38e59d" strokeWidth="2.5" />
            <text x="515" y="209" fill="#b7d2cd" fontSize="11" fontFamily="var(--font-mono)">Yb (Pin 9)</text>
            <text x="648" y="220" fill="#38e59d" fontSize="15" fontFamily="var(--font-mono)" fontWeight="700">CARRY</text>

            <text x="515" y="54" fill="#b7d2cd" fontSize="11" fontFamily="var(--font-mono)">Pin 1 (Ea′), Pin 15 (Eb′) → GND (0)</text>
          </svg>
        ),
      },
      {
        id: 'exp2-fs',
        label: 'Part B · Full Subtractor (IC 74153)',
        caption: 'Only MUX B connections change for Borrow: I0b=C, I1b=1, I2b=0, I3b=C while Diff on MUX A matches Sum.',
        takeaways: [
          'MUX A (Diff = Ya, Pin 7) keeps the identical Sum inputs: I0a=C, I1a=C′, I2a=C′, I3a=C.',
          'MUX B (Borrow = Yb, Pin 9): I0b(p10)=C, I1b(p11)=1, I2b(p12)=0, I3b(p13)=C.',
          'Why: When A=0, B=1 (AB=01 → I1b), A−B−C ALWAYS needs a borrow (=1). When A=1, B=0 (I2b), never borrows (=0).',
        ],
        renderSvg: () => (
          <svg
            viewBox="0 0 760 280"
            role="img"
            aria-label="Full Subtractor logic diagram using IC 74153 Dual 4-to-1 Multiplexer"
            style={{ width: '100%', height: 'auto', background: 'var(--bench-bg)', borderRadius: 10, border: '1px solid var(--bench-border)', display: 'block' }}
          >
            <rect x="290" y="25" width="210" height="225" rx="8" fill="#17333d" stroke="#5cd0c8" strokeWidth="2.5" />
            <text x="395" y="135" textAnchor="middle" fill="#eef6f4" fontSize="22" fontFamily="var(--font-mono)" fontWeight="700">IC 74153</text>
            <text x="395" y="155" textAnchor="middle" fill="#b7d2cd" fontSize="11" fontFamily="var(--font-mono)">Full Subtractor Config</text>

            {/* Left lines */}
            <text x="160" y="55" fill="#38e59d" fontSize="11" fontFamily="var(--font-mono)">C → I3a(3), I0a(6)</text>
            <line x1="265" y1="51" x2="290" y2="51" stroke="#38e59d" strokeWidth="2" />
            <text x="148" y="82" fill="#f5b952" fontSize="11" fontFamily="var(--font-mono)">7404(C′) → I2a(4), I1a(5)</text>
            <line x1="275" y1="78" x2="290" y2="78" stroke="#f5b952" strokeWidth="2" />

            <text x="175" y="120" fill="#5cd0c8" fontSize="12" fontFamily="var(--font-mono)" fontWeight="700">A → S1(2), B → S0(14)</text>
            <line x1="275" y1="116" x2="290" y2="116" stroke="#5cd0c8" strokeWidth="2" />

            <text x="170" y="165" fill="#38e59d" fontSize="11" fontFamily="var(--font-mono)">C → I3b(13), I0b(10)</text>
            <line x1="275" y1="161" x2="290" y2="161" stroke="#38e59d" strokeWidth="2" />
            <text x="170" y="192" fill="#b7d2cd" fontSize="11" fontFamily="var(--font-mono)">Logic 0 → I2b(12)</text>
            <line x1="275" y1="188" x2="290" y2="188" stroke="#b7d2cd" strokeWidth="2" />
            <text x="170" y="218" fill="#9fe0b5" fontSize="11" fontFamily="var(--font-mono)">Logic 1 → I1b(11)</text>
            <line x1="275" y1="214" x2="290" y2="214" stroke="#9fe0b5" strokeWidth="2" />

            {/* Right outputs */}
            <line x1="500" y1="80" x2="640" y2="80" stroke="#38e59d" strokeWidth="2.5" />
            <text x="515" y="74" fill="#b7d2cd" fontSize="11" fontFamily="var(--font-mono)">Ya (Pin 7)</text>
            <text x="648" y="85" fill="#38e59d" fontSize="15" fontFamily="var(--font-mono)" fontWeight="700">DIFF</text>

            <line x1="500" y1="190" x2="640" y2="190" stroke="#38e59d" strokeWidth="2.5" />
            <text x="515" y="184" fill="#b7d2cd" fontSize="11" fontFamily="var(--font-mono)">Yb (Pin 9)</text>
            <text x="648" y="195" fill="#38e59d" fontSize="15" fontFamily="var(--font-mono)" fontWeight="700">BORROW</text>
          </svg>
        ),
      },
      {
        id: 'exp2-tree',
        label: 'Assignment 3 · 8:1 & 16:1 MUX Tree',
        caption: 'Manual Assignment 3 (Page 5): Cascading smaller MUXes using higher-order select lines S2 / S3.',
        takeaways: [
          '8:1 MUX = two 4:1 MUXes (selected by S1,S0) feeding a final 2:1 MUX switched by MSB S2.',
          '16:1 MUX = two 8:1 MUXes (selected by S2,S1,S0) feeding a 4:1 MUX switched by MSB S3 (with unused inputs unused/tied).',
        ],
        renderSvg: () => (
          <svg
            viewBox="0 0 760 250"
            role="img"
            aria-label="Assignment 3 8-to-1 and 16-to-1 MUX tree block diagrams"
            style={{ width: '100%', height: 'auto', background: 'var(--bench-bg)', borderRadius: 10, border: '1px solid var(--bench-border)', display: 'block' }}
          >
            {/* Left: 8:1 MUX */}
            <text x="170" y="26" textAnchor="middle" fill="#eef6f4" fontSize="14" fontFamily="var(--font-mono)" fontWeight="700">8:1 MUX (2 × 4:1 + 2:1)</text>
            <rect x="65" y="45" width="90" height="68" rx="6" fill="#17333d" stroke="#5cd0c8" strokeWidth="2" />
            <text x="110" y="75" textAnchor="middle" fill="#eef6f4" fontSize="12" fontFamily="var(--font-mono)">4:1 MUX</text>
            <text x="110" y="95" textAnchor="middle" fill="#b7d2cd" fontSize="10" fontFamily="var(--font-mono)">I0..I3 (S1,S0)</text>

            <rect x="65" y="135" width="90" height="68" rx="6" fill="#17333d" stroke="#5cd0c8" strokeWidth="2" />
            <text x="110" y="165" textAnchor="middle" fill="#eef6f4" fontSize="12" fontFamily="var(--font-mono)">4:1 MUX</text>
            <text x="110" y="185" textAnchor="middle" fill="#b7d2cd" fontSize="10" fontFamily="var(--font-mono)">I4..I7 (S1,S0)</text>

            <rect x="210" y="92" width="80" height="64" rx="6" fill="#1f4f42" stroke="#38e59d" strokeWidth="2" />
            <text x="250" y="122" textAnchor="middle" fill="#eef6f4" fontSize="12" fontFamily="var(--font-mono)">2:1 MUX</text>
            <text x="250" y="140" textAnchor="middle" fill="#38e59d" fontSize="10" fontFamily="var(--font-mono)">Sel: S2</text>

            <line x1="155" y1="79" x2="210" y2="112" stroke="#5cd0c8" strokeWidth="2" />
            <line x1="155" y1="169" x2="210" y2="136" stroke="#5cd0c8" strokeWidth="2" />
            <line x1="290" y1="124" x2="345" y2="124" stroke="#38e59d" strokeWidth="2.5" />
            <text x="325" y="114" fill="#38e59d" fontSize="13" fontFamily="var(--font-mono)" fontWeight="700">f</text>

            {/* Right: 16:1 MUX */}
            <text x="560" y="26" textAnchor="middle" fill="#eef6f4" fontSize="14" fontFamily="var(--font-mono)" fontWeight="700">16:1 MUX (2 × 8:1 + 4:1)</text>
            <rect x="435" y="45" width="95" height="68" rx="6" fill="#17333d" stroke="#5cd0c8" strokeWidth="2" />
            <text x="482" y="75" textAnchor="middle" fill="#eef6f4" fontSize="12" fontFamily="var(--font-mono)">8:1 MUX</text>
            <text x="482" y="95" textAnchor="middle" fill="#b7d2cd" fontSize="10" fontFamily="var(--font-mono)">I0..I7 (S2,S1,S0)</text>

            <rect x="435" y="135" width="95" height="68" rx="6" fill="#17333d" stroke="#5cd0c8" strokeWidth="2" />
            <text x="482" y="165" textAnchor="middle" fill="#eef6f4" fontSize="12" fontFamily="var(--font-mono)">8:1 MUX</text>
            <text x="482" y="185" textAnchor="middle" fill="#b7d2cd" fontSize="10" fontFamily="var(--font-mono)">I8..I15 (S2..S0)</text>

            <rect x="585" y="92" width="85" height="64" rx="6" fill="#1f4f42" stroke="#38e59d" strokeWidth="2" />
            <text x="627" y="122" textAnchor="middle" fill="#eef6f4" fontSize="12" fontFamily="var(--font-mono)">4:1 MUX</text>
            <text x="627" y="140" textAnchor="middle" fill="#38e59d" fontSize="10" fontFamily="var(--font-mono)">Sel: S3</text>

            <line x1="530" y1="79" x2="585" y2="112" stroke="#5cd0c8" strokeWidth="2" />
            <line x1="530" y1="169" x2="585" y2="136" stroke="#5cd0c8" strokeWidth="2" />
            <line x1="670" y1="124" x2="725" y2="124" stroke="#38e59d" strokeWidth="2.5" />
            <text x="705" y="114" fill="#38e59d" fontSize="13" fontFamily="var(--font-mono)" fontWeight="700">f</text>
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
        caption: 'Manual Page 6 Logic Diagram: 7404 NOT + 7408 AND produce A>B and A<B; 7486 XOR + 7404 NOT (EX-NOR) produce A=B.',
        takeaways: [
          'A > B = A · B′ (pin 3 of 7408); A < B = A′ · B (pin 6 of 7408).',
          'A = B = (A ⊕ B)′ (7486 output inverted via 7404 NOT gate).',
        ],
        renderSvg: () => (
          <svg
            viewBox="0 0 700 220"
            role="img"
            aria-label="1-bit magnitude comparator logic diagram"
            style={{ width: '100%', height: 'auto', background: 'var(--bench-bg)', borderRadius: 10, border: '1px solid var(--bench-border)', display: 'block' }}
          >
            <text x="38" y="65" fill="#eef6f4" fontSize="14" fontFamily="var(--font-mono)" fontWeight="700">A</text>
            <text x="38" y="160" fill="#eef6f4" fontSize="14" fontFamily="var(--font-mono)" fontWeight="700">B</text>
            <line x1="58" y1="60" x2="340" y2="60" stroke="#5cd0c8" strokeWidth="2" />
            <line x1="58" y1="155" x2="340" y2="155" stroke="#5cd0c8" strokeWidth="2" />

            {/* Top AND (A>B = A.B') */}
            <rect x="340" y="34" width="110" height="46" rx="6" fill="#17333d" stroke="#38e59d" strokeWidth="2" />
            <text x="395" y="61" textAnchor="middle" fill="#eef6f4" fontSize="12" fontFamily="var(--font-mono)">7408 (A · B′)</text>
            <line x1="450" y1="57" x2="560" y2="57" stroke="#38e59d" strokeWidth="2.5" />
            <text x="572" y="62" fill="#38e59d" fontSize="14" fontFamily="var(--font-mono)" fontWeight="700">A &gt; B</text>

            {/* Middle EX-NOR (A=B) */}
            <rect x="340" y="92" width="110" height="42" rx="6" fill="#17333d" stroke="#5cd0c8" strokeWidth="2" />
            <text x="395" y="117" textAnchor="middle" fill="#eef6f4" fontSize="12" fontFamily="var(--font-mono)">7486 + 7404</text>
            <line x1="200" y1="60" x2="200" y2="104" stroke="#5cd0c8" strokeWidth="1.8" />
            <line x1="200" y1="104" x2="340" y2="104" stroke="#5cd0c8" strokeWidth="1.8" />
            <line x1="220" y1="155" x2="220" y2="122" stroke="#5cd0c8" strokeWidth="1.8" />
            <line x1="220" y1="122" x2="340" y2="122" stroke="#5cd0c8" strokeWidth="1.8" />
            <line x1="450" y1="113" x2="560" y2="113" stroke="#5cd0c8" strokeWidth="2.5" />
            <text x="572" y="118" fill="#5cd0c8" fontSize="14" fontFamily="var(--font-mono)" fontWeight="700">A = B</text>

            {/* Bottom AND (A<B = A'.B) */}
            <rect x="340" y="146" width="110" height="46" rx="6" fill="#17333d" stroke="#f5b952" strokeWidth="2" />
            <text x="395" y="173" textAnchor="middle" fill="#eef6f4" fontSize="12" fontFamily="var(--font-mono)">7408 (A′ · B)</text>
            <line x1="450" y1="169" x2="560" y2="169" stroke="#f5b952" strokeWidth="2.5" />
            <text x="572" y="174" fill="#f5b952" fontSize="14" fontFamily="var(--font-mono)" fontWeight="700">A &lt; B</text>

            <text x="275" y="47" fill="#b7d2cd" fontSize="10" fontFamily="var(--font-mono)">B′ via 7404 →</text>
            <text x="275" y="185" fill="#b7d2cd" fontSize="10" fontFamily="var(--font-mono)">A′ via 7404 →</text>
          </svg>
        ),
      },
      {
        id: 'exp3-2bit-diag',
        label: 'Part B · 2-Bit Magnitude Comparator',
        caption: 'Manual Page 7 Logic Diagram: 3-input/2-input NAND network (7400/7410) for A>B and A<B, plus EX-NOR pairs (7486+7404+7408) for A=B.',
        takeaways: [
          'MSB priority: If A1 ≠ B1, MSB immediately decides A>B (A1·B1′) or A<B (A1′·B1).',
          'Tie-breaker on LSB: When A1 = B1, the 2nd & 3rd product terms check (A0 vs B0).',
          'A = B holds only when BOTH bit pairs agree: (A1 ⊕ B1)′ · (A0 ⊕ B0)′.',
        ],
        renderSvg: () => (
          <svg
            viewBox="0 0 760 280"
            role="img"
            aria-label="2-bit magnitude comparator logic diagram"
            style={{ width: '100%', height: 'auto', background: 'var(--bench-bg)', borderRadius: 10, border: '1px solid var(--bench-border)', display: 'block' }}
          >
            {/* A > B */}
            <rect x="40" y="22" width="460" height="72" rx="8" fill="#17333d" stroke="#38e59d" strokeWidth="2" />
            <text x="58" y="48" fill="#38e59d" fontSize="13" fontFamily="var(--font-mono)" fontWeight="700">A &gt; B NAND Network</text>
            <text x="58" y="72" fill="#eef6f4" fontSize="12" fontFamily="var(--font-mono)">
              Terms: (A1·B1′)′, (A1·A0·B0′)′, (A0·B1′·B0′)′ → 3-i/p NAND (7410)
            </text>
            <line x1="500" y1="58" x2="610" y2="58" stroke="#38e59d" strokeWidth="2.5" />
            <text x="622" y="63" fill="#38e59d" fontSize="15" fontFamily="var(--font-mono)" fontWeight="700">A &gt; B</text>

            {/* A = B */}
            <rect x="40" y="106" width="460" height="66" rx="8" fill="#17333d" stroke="#5cd0c8" strokeWidth="2" />
            <text x="58" y="132" fill="#5cd0c8" fontSize="13" fontFamily="var(--font-mono)" fontWeight="700">A = B Equality Stage</text>
            <text x="58" y="154" fill="#eef6f4" fontSize="12" fontFamily="var(--font-mono)">
              EX-NOR(A1,B1) AND EX-NOR(A0,B0) via 7486 + 7404 + 7408
            </text>
            <line x1="500" y1="139" x2="610" y2="139" stroke="#5cd0c8" strokeWidth="2.5" />
            <text x="622" y="144" fill="#5cd0c8" fontSize="15" fontFamily="var(--font-mono)" fontWeight="700">A = B</text>

            {/* A < B */}
            <rect x="40" y="184" width="460" height="72" rx="8" fill="#17333d" stroke="#f5b952" strokeWidth="2" />
            <text x="58" y="210" fill="#f5b952" fontSize="13" fontFamily="var(--font-mono)" fontWeight="700">A &lt; B NAND Network</text>
            <text x="58" y="234" fill="#eef6f4" fontSize="12" fontFamily="var(--font-mono)">
              Terms: (A1′·B1)′, (A1′·A0′·B0)′, (A0′·B1·B0)′ → 3-i/p NAND (7410)
            </text>
            <line x1="500" y1="220" x2="610" y2="220" stroke="#f5b952" strokeWidth="2.5" />
            <text x="622" y="225" fill="#f5b952" fontSize="15" fontFamily="var(--font-mono)" fontWeight="700">A &lt; B</text>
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
        caption: 'Manual Page 8 Diagram: B2 and B2′ (via 7404) enable the two 2:4 halves of IC 74139; active-low minterms combine in IC 7420 4-input NANDs.',
        takeaways: [
          'Upper half (1Y0..1Y3) covers minterms 0–3 when E1′ (Pin 1) = B2 = 0.',
          'Lower half (2Y0..2Y3) covers minterms 4–7 when E2′ (Pin 15) = B2′ = 0.',
          'Connecting active-LOW 1Y1,1Y2,2Y1,2Y2 into IC 7420 NAND produces active-HIGH G0 = Σm(1,2,5,6).',
        ],
        renderSvg: () => (
          <svg
            viewBox="0 0 760 270"
            role="img"
            aria-label="Binary to Gray code converter using IC 74139 and IC 7420"
            style={{ width: '100%', height: 'auto', background: 'var(--bench-bg)', borderRadius: 10, border: '1px solid var(--bench-border)', display: 'block' }}
          >
            <text x="35" y="65" fill="#5cd0c8" fontSize="13" fontFamily="var(--font-mono)" fontWeight="700">B0 → S0</text>
            <text x="35" y="105" fill="#5cd0c8" fontSize="13" fontFamily="var(--font-mono)" fontWeight="700">B1 → S1</text>
            <text x="35" y="190" fill="#f5b952" fontSize="13" fontFamily="var(--font-mono)" fontWeight="700">B2 (E1′, G2)</text>
            <text x="35" y="218" fill="#f5b952" fontSize="11" fontFamily="var(--font-mono)">7404(B2′) → E2′</text>

            <rect x="190" y="32" width="175" height="205" rx="8" fill="#17333d" stroke="#5cd0c8" strokeWidth="2.5" />
            <text x="277" y="130" textAnchor="middle" fill="#eef6f4" fontSize="20" fontFamily="var(--font-mono)" fontWeight="700">IC 74139</text>
            <text x="277" y="150" textAnchor="middle" fill="#b7d2cd" fontSize="10" fontFamily="var(--font-mono)">Dual 2:4 Active-LOW</text>

            <rect x="460" y="42" width="125" height="58" rx="6" fill="#1f4f42" stroke="#38e59d" strokeWidth="2" />
            <text x="522" y="70" textAnchor="middle" fill="#eef6f4" fontSize="12" fontFamily="var(--font-mono)">7420 (4-NAND)</text>
            <text x="522" y="88" textAnchor="middle" fill="#9fe0b5" fontSize="10" fontFamily="var(--font-mono)">m(1, 2, 5, 6)</text>

            <rect x="460" y="122" width="125" height="58" rx="6" fill="#1f4f42" stroke="#38e59d" strokeWidth="2" />
            <text x="522" y="150" textAnchor="middle" fill="#eef6f4" fontSize="12" fontFamily="var(--font-mono)">7420 (4-NAND)</text>
            <text x="522" y="168" textAnchor="middle" fill="#9fe0b5" fontSize="10" fontFamily="var(--font-mono)">m(2, 3, 4, 5)</text>

            <line x1="365" y1="65" x2="460" y2="65" stroke="#5cd0c8" strokeWidth="2" />
            <line x1="365" y1="145" x2="460" y2="145" stroke="#5cd0c8" strokeWidth="2" />
            <line x1="585" y1="71" x2="660" y2="71" stroke="#38e59d" strokeWidth="2.5" />
            <text x="670" y="76" fill="#38e59d" fontSize="15" fontFamily="var(--font-mono)" fontWeight="700">G0</text>
            <line x1="585" y1="151" x2="660" y2="151" stroke="#38e59d" strokeWidth="2.5" />
            <text x="670" y="156" fill="#38e59d" fontSize="15" fontFamily="var(--font-mono)" fontWeight="700">G1</text>

            <line x1="160" y1="192" x2="160" y2="245" stroke="#f5b952" strokeWidth="2" />
            <line x1="160" y1="245" x2="660" y2="245" stroke="#f5b952" strokeWidth="2.5" />
            <text x="670" y="250" fill="#f5b952" fontSize="15" fontFamily="var(--font-mono)" fontWeight="700">G2 = B2</text>
          </svg>
        ),
      },
      {
        id: 'exp4-7447-diag',
        label: 'Part B1 · BCD → 7-Segment (IC 7447)',
        caption: 'Manual Page 9 Diagram: 7447 decodes BCD (D C B A) onto 7 active-LOW outputs (a–g) to light a Common Anode display.',
        takeaways: [
          'Pins LT (3), BI/RBO (4), RBI (5) connect to +5V (Vcc) for normal decimal display.',
          'Common Anode LEDs share +5V at the common pin; pulling any segment a–g LOW (=0) lights that LED.',
        ],
        renderSvg: () => (
          <svg
            viewBox="0 0 760 240"
            role="img"
            aria-label="IC 7447 BCD to 7-segment decoder diagram"
            style={{ width: '100%', height: 'auto', background: 'var(--bench-bg)', borderRadius: 10, border: '1px solid var(--bench-border)', display: 'block' }}
          >
            <rect x="200" y="30" width="160" height="175" rx="8" fill="#17333d" stroke="#5cd0c8" strokeWidth="2.5" />
            <text x="280" y="112" textAnchor="middle" fill="#eef6f4" fontSize="20" fontFamily="var(--font-mono)" fontWeight="700">IC 7447</text>
            <text x="280" y="135" textAnchor="middle" fill="#b7d2cd" fontSize="10" fontFamily="var(--font-mono)">Vcc=16, GND=8</text>
            <text x="280" y="155" textAnchor="middle" fill="#f5b952" fontSize="10" fontFamily="var(--font-mono)">LT(3),RBO(4),RBI(5)→+5V</text>

            <text x="40" y="72" fill="#5cd0c8" fontSize="12" fontFamily="var(--font-mono)">D (Pin 6) →</text>
            <text x="40" y="96" fill="#5cd0c8" fontSize="12" fontFamily="var(--font-mono)">C (Pin 2) →</text>
            <text x="40" y="120" fill="#5cd0c8" fontSize="12" fontFamily="var(--font-mono)">B (Pin 1) →</text>
            <text x="40" y="144" fill="#5cd0c8" fontSize="12" fontFamily="var(--font-mono)">A (Pin 7) →</text>

            {['a (p13)', 'b (p12)', 'c (p11)', 'd (p10)', 'e (p9)', 'f (p15)', 'g (p14)'].map((lbl, idx) => (
              <g key={lbl}>
                <line x1="360" y1={50 + idx * 22} x2="500" y2={50 + idx * 22} stroke="#38e59d" strokeWidth="2" />
                <text x="374" y={46 + idx * 22} fill="#9fe0b5" fontSize="10" fontFamily="var(--font-mono)">{lbl}</text>
              </g>
            ))}

            <rect x="500" y="34" width="175" height="168" rx="8" fill="#132b33" stroke="#38e59d" strokeWidth="2.5" />
            <text x="587" y="75" textAnchor="middle" fill="#38e59d" fontSize="14" fontFamily="var(--font-mono)" fontWeight="700">7-Seg Display</text>
            <text x="587" y="102" textAnchor="middle" fill="#eef6f4" fontSize="12" fontFamily="var(--font-mono)">Common Anode</text>
            <text x="587" y="126" textAnchor="middle" fill="#f5b952" fontSize="11" fontFamily="var(--font-mono)">Common → +5V</text>
            <text x="587" y="152" textAnchor="middle" fill="#b7d2cd" fontSize="11" fontFamily="var(--font-mono)">0 = ON · 1 = OFF</text>
          </svg>
        ),
      },
      {
        id: 'exp4-74147-diag',
        label: 'Part B2 · Priority Encoder (IC 74147)',
        caption: 'Manual Page 10 Diagram: 9 active-LOW decimal lines encode to 4 active-LOW BCD bits (D′, C′, B′, A′).',
        takeaways: [
          'Input 9 (Pin 10) has highest priority; all inputs HIGH yields active-LOW 1111 (implied zero).',
          'Active-LOW outputs: A(p9), B(p7), C(p6), D(p14), Vcc(p16), GND(p8).',
        ],
        renderSvg: () => (
          <svg
            viewBox="0 0 760 220"
            role="img"
            aria-label="IC 74147 9-to-4 priority encoder logic diagram"
            style={{ width: '100%', height: 'auto', background: 'var(--bench-bg)', borderRadius: 10, border: '1px solid var(--bench-border)', display: 'block' }}
          >
            <rect x="245" y="26" width="215" height="168" rx="8" fill="#17333d" stroke="#5cd0c8" strokeWidth="2.5" />
            <text x="352" y="104" textAnchor="middle" fill="#eef6f4" fontSize="20" fontFamily="var(--font-mono)" fontWeight="700">IC 74147</text>
            <text x="352" y="128" textAnchor="middle" fill="#b7d2cd" fontSize="11" fontFamily="var(--font-mono)">9-to-4 Priority Encoder</text>
            <text x="352" y="148" textAnchor="middle" fill="#f5b952" fontSize="10" fontFamily="var(--font-mono)">Active-LOW In &amp; Out</text>

            <text x="45" y="65" fill="#5cd0c8" fontSize="12" fontFamily="var(--font-mono)">Inputs 1′..8′ (p11..13, 1..5)</text>
            <line x1="220" y1="61" x2="245" y2="61" stroke="#5cd0c8" strokeWidth="2" />
            <text x="45" y="155" fill="#38e59d" fontSize="12" fontFamily="var(--font-mono)" fontWeight="700">Input 9′ (Pin 10, Highest)</text>
            <line x1="220" y1="151" x2="245" y2="151" stroke="#38e59d" strokeWidth="2" />

            <text x="485" y="62" fill="#38e59d" fontSize="13" fontFamily="var(--font-mono)" fontWeight="700">Pin 9 → A′ (LSB)</text>
            <text x="485" y="92" fill="#38e59d" fontSize="13" fontFamily="var(--font-mono)" fontWeight="700">Pin 7 → B′</text>
            <text x="485" y="122" fill="#38e59d" fontSize="13" fontFamily="var(--font-mono)" fontWeight="700">Pin 6 → C′</text>
            <text x="485" y="152" fill="#38e59d" fontSize="13" fontFamily="var(--font-mono)" fontWeight="700">Pin 14 → D′ (MSB)</text>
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
        caption: 'Manual Page 11 Logic Diagram: Master stage latches J, K on CLK=1 while Slave holds previous Qs; inverted clock (7400) transfers Qm → Qs cleanly on CLK=0.',
        takeaways: [
          'Master uses two 3-input NAND gates (7410) + two 2-input NAND gates (7400); Slave adds Pr′ & Cr′ overrides via 7410.',
          'Because Slave receives CLK′ through a 7400 inverter, Master and Slave are NEVER transparent at the same instant — zero race-around condition.',
        ],
        renderSvg: () => (
          <svg
            viewBox="0 0 760 260"
            role="img"
            aria-label="Master-Slave JK Flip-Flop using NAND gates"
            style={{ width: '100%', height: 'auto', background: 'var(--bench-bg)', borderRadius: 10, border: '1px solid var(--bench-border)', display: 'block' }}
          >
            {/* Master Block */}
            <rect x="115" y="34" width="235" height="145" rx="8" fill="#17333d" stroke="#5cd0c8" strokeWidth="2.5" />
            <text x="232" y="58" textAnchor="middle" fill="#5cd0c8" fontSize="13" fontFamily="var(--font-mono)" fontWeight="700">MASTER STAGE (CLK = 1)</text>
            <text x="232" y="96" textAnchor="middle" fill="#eef6f4" fontSize="12" fontFamily="var(--font-mono)">2× 7410 (3-NAND) + 7400 Latch</text>
            <text x="232" y="124" textAnchor="middle" fill="#b7d2cd" fontSize="11" fontFamily="var(--font-mono)">Samples J, K &amp; feedback Qs, Qs′</text>
            <text x="315" y="76" fill="#38e59d" fontSize="12" fontFamily="var(--font-mono)">Qm →</text>
            <text x="315" y="156" fill="#38e59d" fontSize="12" fontFamily="var(--font-mono)">Qm′ →</text>

            {/* Slave Block */}
            <rect x="430" y="34" width="235" height="145" rx="8" fill="#1f4f42" stroke="#38e59d" strokeWidth="2.5" />
            <text x="547" y="58" textAnchor="middle" fill="#38e59d" fontSize="13" fontFamily="var(--font-mono)" fontWeight="700">SLAVE STAGE (CLK = 0)</text>
            <text x="547" y="96" textAnchor="middle" fill="#eef6f4" fontSize="12" fontFamily="var(--font-mono)">2× 7400 + 2× 7410 (Pr′, Cr′)</text>
            <text x="547" y="124" textAnchor="middle" fill="#b7d2cd" fontSize="11" fontFamily="var(--font-mono)">Outputs update on falling edge</text>

            {/* Signals */}
            <line x1="40" y1="74" x2="115" y2="74" stroke="#5cd0c8" strokeWidth="2" />
            <text x="20" y="78" fill="#5cd0c8" fontSize="13" fontFamily="var(--font-mono)" fontWeight="700">J</text>
            <line x1="40" y1="145" x2="115" y2="145" stroke="#5cd0c8" strokeWidth="2" />
            <text x="20" y="149" fill="#5cd0c8" fontSize="13" fontFamily="var(--font-mono)" fontWeight="700">K</text>

            <line x1="350" y1="74" x2="430" y2="74" stroke="#38e59d" strokeWidth="2" />
            <line x1="350" y1="145" x2="430" y2="145" stroke="#38e59d" strokeWidth="2" />

            <line x1="665" y1="74" x2="720" y2="74" stroke="#38e59d" strokeWidth="2.5" />
            <text x="726" y="78" fill="#38e59d" fontSize="14" fontFamily="var(--font-mono)" fontWeight="700">Qs</text>
            <line x1="665" y1="145" x2="720" y2="145" stroke="#38e59d" strokeWidth="2.5" />
            <text x="726" y="149" fill="#38e59d" fontSize="14" fontFamily="var(--font-mono)" fontWeight="700">Qs′</text>

            {/* Clock + Inverter */}
            <line x1="40" y1="215" x2="310" y2="215" stroke="#f5b952" strokeWidth="2" />
            <line x1="160" y1="215" x2="160" y2="179" stroke="#f5b952" strokeWidth="2" />
            <text x="16" y="220" fill="#f5b952" fontSize="13" fontFamily="var(--font-mono)" fontWeight="700">CLK</text>
            <rect x="310" y="198" width="115" height="34" rx="5" fill="#1b3a44" stroke="#f5b952" strokeWidth="2" />
            <text x="367" y="219" textAnchor="middle" fill="#f5b952" fontSize="11" fontFamily="var(--font-mono)">7400 Inv (CLK′)</text>
            <line x1="425" y1="215" x2="547" y2="215" stroke="#f5b952" strokeWidth="2" />
            <line x1="547" y1="215" x2="547" y2="179" stroke="#f5b952" strokeWidth="2" />
          </svg>
        ),
      },
      {
        id: 'exp5-dt-diag',
        label: 'D & T Flip-Flop Conversions',
        caption: 'Manual Page 12 Assignment: Convert your Master-Slave JK Flip-Flop into D Flip-Flop and T Flip-Flop.',
        takeaways: [
          'D Flip-Flop: Connect D → J and D′ (inverted via NAND/NOT) → K so J and K are always complements (Q⁺ = D).',
          'T Flip-Flop: Tie J and K together as input T: T=0 holds state (J=K=0), T=1 toggles state (J=K=1).',
        ],
        renderSvg: () => (
          <svg
            viewBox="0 0 760 220"
            role="img"
            aria-label="D Flip-Flop and T Flip-Flop realization from Master-Slave JK"
            style={{ width: '100%', height: 'auto', background: 'var(--bench-bg)', borderRadius: 10, border: '1px solid var(--bench-border)', display: 'block' }}
          >
            {/* D FF */}
            <text x="175" y="28" textAnchor="middle" fill="#5cd0c8" fontSize="14" fontFamily="var(--font-mono)" fontWeight="700">D Flip-Flop (K = D′)</text>
            <rect x="120" y="48" width="145" height="130" rx="8" fill="#17333d" stroke="#5cd0c8" strokeWidth="2" />
            <text x="192" y="108" textAnchor="middle" fill="#eef6f4" fontSize="13" fontFamily="var(--font-mono)">MS-JK FF</text>
            <text x="132" y="76" fill="#38e59d" fontSize="12" fontFamily="var(--font-mono)">J</text>
            <text x="132" y="152" fill="#f5b952" fontSize="12" fontFamily="var(--font-mono)">K</text>
            <line x1="32" y1="72" x2="120" y2="72" stroke="#38e59d" strokeWidth="2" />
            <text x="16" y="76" fill="#38e59d" fontSize="13" fontFamily="var(--font-mono)" fontWeight="700">D</text>
            <line x1="65" y1="72" x2="65" y2="148" stroke="#f5b952" strokeWidth="2" />
            <circle cx="90" cy="148" r="10" fill="#1b3a44" stroke="#f5b952" strokeWidth="2" />
            <text x="90" y="152" textAnchor="middle" fill="#f5b952" fontSize="11" fontFamily="var(--font-mono)">!</text>
            <line x1="65" y1="148" x2="80" y2="148" stroke="#f5b952" strokeWidth="2" />
            <line x1="100" y1="148" x2="120" y2="148" stroke="#f5b952" strokeWidth="2" />
            <line x1="265" y1="76" x2="315" y2="76" stroke="#38e59d" strokeWidth="2" />
            <text x="322" y="80" fill="#38e59d" fontSize="13" fontFamily="var(--font-mono)">Qs</text>

            {/* T FF */}
            <text x="555" y="28" textAnchor="middle" fill="#38e59d" fontSize="14" fontFamily="var(--font-mono)" fontWeight="700">T Flip-Flop (J = K = T)</text>
            <rect x="495" y="48" width="145" height="130" rx="8" fill="#1f4f42" stroke="#38e59d" strokeWidth="2" />
            <text x="567" y="108" textAnchor="middle" fill="#eef6f4" fontSize="13" fontFamily="var(--font-mono)">MS-JK FF</text>
            <text x="507" y="76" fill="#38e59d" fontSize="12" fontFamily="var(--font-mono)">J</text>
            <text x="507" y="152" fill="#38e59d" fontSize="12" fontFamily="var(--font-mono)">K</text>
            <line x1="408" y1="110" x2="450" y2="110" stroke="#38e59d" strokeWidth="2" />
            <line x1="450" y1="72" x2="450" y2="148" stroke="#38e59d" strokeWidth="2" />
            <line x1="450" y1="72" x2="495" y2="72" stroke="#38e59d" strokeWidth="2" />
            <line x1="450" y1="148" x2="495" y2="148" stroke="#38e59d" strokeWidth="2" />
            <text x="392" y="114" fill="#38e59d" fontSize="13" fontFamily="var(--font-mono)" fontWeight="700">T</text>
            <line x1="640" y1="76" x2="690" y2="76" stroke="#38e59d" strokeWidth="2" />
            <text x="697" y="80" fill="#38e59d" fontSize="13" fontFamily="var(--font-mono)">Qs</text>
          </svg>
        ),
      },
    ];
  }

  if (expKey === 'exp-6') {
    return [
      {
        id: 'exp6-74192-diag',
        label: 'Part A · 74192 Mod-6 & Mod-4',
        caption: 'Manual Pages 13–14 Diagrams: Decode the terminal+1 state back to active-LOW LOAD (Pin 11) while presetting P3..P0.',
        takeaways: [
          'Mod-6 Up (2→7): Preset P3..P0 = 0010 (2); decode state 8 (1000) via 7404/7420 NAND → LOAD (Pin 11) so it wraps 7 → 2.',
          'Mod-4 Down (8→5): Preset P3..P0 = 1000 (8); decode state 4 (0100) via 7404/7420 NAND → LOAD (Pin 11) so it wraps 5 → 8.',
        ],
        renderSvg: () => (
          <svg
            viewBox="0 0 760 235"
            role="img"
            aria-label="IC 74192 Mod-6 up and Mod-4 down presettable counter diagrams"
            style={{ width: '100%', height: 'auto', background: 'var(--bench-bg)', borderRadius: 10, border: '1px solid var(--bench-border)', display: 'block' }}
          >
            {/* Mod-6 */}
            <rect x="28" y="24" width="335" height="186" rx="8" fill="#17333d" stroke="#5cd0c8" strokeWidth="2" />
            <text x="195" y="48" textAnchor="middle" fill="#5cd0c8" fontSize="13" fontFamily="var(--font-mono)" fontWeight="700">Mod-6 Up (2 → 7)</text>
            <text x="48" y="80" fill="#eef6f4" fontSize="12" fontFamily="var(--font-mono)">P3..P0 = 0010 (Preset = 2)</text>
            <text x="48" y="106" fill="#eef6f4" fontSize="12" fontFamily="var(--font-mono)">Clk-Up (Pin 5) = Pulse, Clk-Dn (Pin 4) = 1</text>
            <text x="48" y="136" fill="#38e59d" fontSize="12" fontFamily="var(--font-mono)">Detect 1000 (8): Q3 · Q2′ · Q1′ · Q0′ via 7420</text>
            <text x="48" y="164" fill="#f5b952" fontSize="12" fontFamily="var(--font-mono)">NAND output → LOAD (Pin 11, active LOW)</text>
            <text x="48" y="190" fill="#b7d2cd" fontSize="11" fontFamily="var(--font-mono)">Sequence: 2 → 3 → 4 → 5 → 6 → 7 → (8→2)</text>

            {/* Mod-4 */}
            <rect x="395" y="24" width="335" height="186" rx="8" fill="#1f4f42" stroke="#38e59d" strokeWidth="2" />
            <text x="562" y="48" textAnchor="middle" fill="#38e59d" fontSize="13" fontFamily="var(--font-mono)" fontWeight="700">Mod-4 Down (8 → 5)</text>
            <text x="415" y="80" fill="#eef6f4" fontSize="12" fontFamily="var(--font-mono)">P3..P0 = 1000 (Preset = 8)</text>
            <text x="415" y="106" fill="#eef6f4" fontSize="12" fontFamily="var(--font-mono)">Clk-Up (Pin 5) = 1, Clk-Dn (Pin 4) = Pulse</text>
            <text x="415" y="136" fill="#38e59d" fontSize="12" fontFamily="var(--font-mono)">Detect 0100 (4): Q3′ · Q2 · Q1′ · Q0′ via 7420</text>
            <text x="415" y="164" fill="#f5b952" fontSize="12" fontFamily="var(--font-mono)">NAND output → LOAD (Pin 11, active LOW)</text>
            <text x="415" y="190" fill="#b7d2cd" fontSize="11" fontFamily="var(--font-mono)">Sequence: 8 → 7 → 6 → 5 → (4→8)</text>
          </svg>
        ),
      },
      {
        id: 'exp6-usr-diag',
        label: 'Part B · Universal Shift Register (registers.circ)',
        caption: 'Manual Page 15 Observation Diagram: Each of the 4 D Flip-Flops is fed by a 4:1 MUX selecting Hold (00), Shift Right (01), Shift Left (10), or Parallel Load (11).',
        takeaways: [
          'MUX S1,S0 = 00 holds Qn; 01 connects left neighbor Qn+1 (Shift Right); 10 connects right neighbor Qn−1 (Shift Left); 11 loads Parallel Pin Pn.',
          'For Ring Counter: set S1,S0=11 to load 1000, then switch to 01 and tie Q0 → Serial Right Input (D3).',
          'For Johnson Counter: invert Q0 (via NOT gate) into D3 so states double from N=4 to 2N=8.',
        ],
        renderSvg: () => (
          <svg
            viewBox="0 0 760 245"
            role="img"
            aria-label="4-bit Universal Shift Register and Ring/Johnson counter wiring"
            style={{ width: '100%', height: 'auto', background: 'var(--bench-bg)', borderRadius: 10, border: '1px solid var(--bench-border)', display: 'block' }}
          >
            {[0, 1, 2, 3].map((idx) => {
              const x = 90 + idx * 165;
              const bit = 3 - idx;
              return (
                <g key={bit}>
                  <rect x={x} y="32" width="105" height="65" rx="6" fill="#17333d" stroke="#5cd0c8" strokeWidth="2" />
                  <text x={x + 52} y="60" textAnchor="middle" fill="#eef6f4" fontSize="13" fontFamily="var(--font-mono)" fontWeight="700">D-FF {bit}</text>
                  <text x={x + 52} y="80" textAnchor="middle" fill="#38e59d" fontSize="12" fontFamily="var(--font-mono)">Q{bit}</text>

                  <line x1={x + 52} y1="97" x2={x + 52} y2="128" stroke="#38e59d" strokeWidth="2" />

                  <rect x={x} y="128" width="105" height="58" rx="6" fill="#1f4f42" stroke="#38e59d" strokeWidth="2" />
                  <text x={x + 52} y="152" textAnchor="middle" fill="#eef6f4" fontSize="12" fontFamily="var(--font-mono)">4:1 MUX</text>
                  <text x={x + 52} y="170" textAnchor="middle" fill="#b7d2cd" fontSize="10" fontFamily="var(--font-mono)">0:Hold 1:R 2:L 3:P{bit}</text>
                </g>
              );
            })}
            <text x="380" y="216" textAnchor="middle" fill="#f5b952" fontSize="12" fontFamily="var(--font-mono)">
              Ring Feedback: Q0 → D3 (S1=0,S0=1)  |  Johnson Feedback: Q0′ → D3 (Twisted Ring = 8 states)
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
        caption: 'Manual Pages 16–17 Diagram: Synchronous Clock hits all 4 JK Flip-Flops together; combinational AND/OR logic steers J & K inputs from 0000 to 1001 and resets to 0000.',
        takeaways: [
          'J0 = K0 = 1 (LSB toggles every clock); J1 = Q3′·Q0, K1 = Q0; J2 = K2 = Q1·Q0; J3 = Q2·Q1·Q0, K3 = Q0.',
          'At count 9 (1001), Q3′=0 blocks Q1 from setting on the next clock, while K3=Q0=1 resets Q3 → 0000.',
        ],
        renderSvg: () => (
          <svg
            viewBox="0 0 760 235"
            role="img"
            aria-label="Synchronous Mod-10 Decade Counter logic diagram"
            style={{ width: '100%', height: 'auto', background: 'var(--bench-bg)', borderRadius: 10, border: '1px solid var(--bench-border)', display: 'block' }}
          >
            {[
              { lbl: 'FF0 (Q0)', eq: 'J0=1, K0=1' },
              { lbl: 'FF1 (Q1)', eq: 'J1=Q3′Q0, K1=Q0' },
              { lbl: 'FF2 (Q2)', eq: 'J2=K2=Q1Q0' },
              { lbl: 'FF3 (Q3)', eq: 'J3=Q2Q1Q0, K3=Q0' },
            ].map((ff, idx) => {
              const x = 42 + idx * 180;
              return (
                <g key={ff.lbl}>
                  <rect x={x} y="42" width="142" height="118" rx="8" fill="#17333d" stroke="#5cd0c8" strokeWidth="2" />
                  <text x={x + 71} y="72" textAnchor="middle" fill="#eef6f4" fontSize="14" fontFamily="var(--font-mono)" fontWeight="700">{ff.lbl}</text>
                  <text x={x + 71} y="106" textAnchor="middle" fill="#38e59d" fontSize="11" fontFamily="var(--font-mono)">{ff.eq}</text>
                  <text x={x + 71} y="138" textAnchor="middle" fill="#b7d2cd" fontSize="10" fontFamily="var(--font-mono)">CLK ◄ Common</text>
                </g>
              );
            })}
            <line x1="40" y1="192" x2="720" y2="192" stroke="#f5b952" strokeWidth="2.5" />
            <text x="380" y="216" textAnchor="middle" fill="#f5b952" fontSize="12" fontFamily="var(--font-mono)">
              Common Synchronous CLK Pulse → All 4 FFs toggle on the exact same edge (0000 → 1001 → 0000)
            </text>
          </svg>
        ),
      },
      {
        id: 'exp7-lockout-diag',
        label: 'Part B · Self-Correcting 4→6→7→3→1 Counter',
        caption: 'Manual Page 17 State Diagram & Circuit: Unused states 0, 2, 5 are explicitly steered back into the main loop (0→1, 2→3, 5→6) so the counter can never lock up.',
        takeaways: [
          'Valid 5-state loop: 4 (100) → 6 (110) → 7 (111) → 3 (011) → 1 (001) → 4 (100).',
          'K-Map equations: J2=Q1′Q0, K2=Q1Q0 | J1=Q2, K1=Q2′Q0 | J0=Q2′+Q1, K0=Q1′.',
        ],
        renderSvg: () => (
          <svg
            viewBox="0 0 760 250"
            role="img"
            aria-label="Lock-out-free 4-6-7-3-1 synchronous counter state diagram"
            style={{ width: '100%', height: 'auto', background: 'var(--bench-bg)', borderRadius: 10, border: '1px solid var(--bench-border)', display: 'block' }}
          >
            {/* Main loop nodes */}
            {[
              { n: '4 (100)', x: 95, y: 155 },
              { n: '6 (110)', x: 245, y: 155 },
              { n: '7 (111)', x: 395, y: 155 },
              { n: '3 (011)', x: 545, y: 155 },
              { n: '1 (001)', x: 675, y: 155 },
            ].map((node, idx, arr) => (
              <g key={node.n}>
                <rect x={node.x - 45} y={node.y - 22} width="90" height="44" rx="22" fill="#1f4f42" stroke="#38e59d" strokeWidth="2.5" />
                <text x={node.x} y={node.y + 5} textAnchor="middle" fill="#eef6f4" fontSize="13" fontFamily="var(--font-mono)" fontWeight="700">{node.n}</text>
                {idx < arr.length - 1 && (
                  <line x1={node.x + 45} y1={node.y} x2={arr[idx + 1].x - 45} y2={node.y} stroke="#38e59d" strokeWidth="2.5" />
                )}
              </g>
            ))}
            {/* Wrap back 1 -> 4 */}
            <path d="M 675 177 L 675 222 L 95 222 L 95 177" fill="none" stroke="#38e59d" strokeWidth="2.5" />
            <text x="385" y="214" textAnchor="middle" fill="#9fe0b5" fontSize="11" fontFamily="var(--font-mono)">1 wraps back → 4</text>

            {/* Unused state recovery nodes */}
            {[
              { n: '5 → 6', x: 245, y: 58 },
              { n: '2 → 3', x: 545, y: 58 },
              { n: '0 → 1', x: 675, y: 58 },
            ].map((u) => (
              <g key={u.n}>
                <rect x={u.x - 40} y={u.y - 20} width="80" height="40" rx="20" fill="#2b2210" stroke="#f5b952" strokeWidth="2" />
                <text x={u.x} y={u.y + 5} textAnchor="middle" fill="#f5d88a" fontSize="13" fontFamily="var(--font-mono)" fontWeight="700">{u.n}</text>
                <line x1={u.x} y1={u.y + 20} x2={u.x} y2="133" stroke="#f5b952" strokeWidth="2" strokeDasharray="4 3" />
              </g>
            ))}
            <text x="115" y="54" textAnchor="middle" fill="#f5b952" fontSize="12" fontFamily="var(--font-mono)">Unused states recover</text>
            <text x="115" y="72" textAnchor="middle" fill="#f5b952" fontSize="11" fontFamily="var(--font-mono)">(No lock-out condition)</text>
          </svg>
        ),
      },
    ];
  }

  if (expKey === 'exp-8-10') {
    return [
      {
        id: 'exp8-cpu-diag',
        label: '4-Bit CPU Datapath (CPU.circ)',
        caption: 'Combined Experiments 8, 9 & 10: PC fetches 16-bit instructions from ROM; Control Unit drives Register File (RA, RB), ALU operation, Flags, and Result Write-back.',
        takeaways: [
          'Exp 8 (ALU): Computes ADD, SUB, AND, OR, XOR, NOT, SHL, SHR and updates Carry (C) & Zero (Z) status flags.',
          'Exp 9 (Register File): 4× 4-bit registers R0..R3 with dual read ports (RA, RB) and synchronous write port (RD).',
          'Exp 10 (Control Unit & ROM): Executes Manual Programs 1–4 cycle-by-cycle using the PC + 16-bit Instruction Decoder.',
        ],
        renderSvg: () => (
          <svg
            viewBox="0 0 760 265"
            role="img"
            aria-label="4-bit CPU datapath block diagram matching CPU.circ"
            style={{ width: '100%', height: 'auto', background: 'var(--bench-bg)', borderRadius: 10, border: '1px solid var(--bench-border)', display: 'block' }}
          >
            <rect x="28" y="34" width="115" height="72" rx="8" fill="#17333d" stroke="#5cd0c8" strokeWidth="2" />
            <text x="85" y="65" textAnchor="middle" fill="#eef6f4" fontSize="13" fontFamily="var(--font-mono)" fontWeight="700">PC (4-bit)</text>
            <text x="85" y="88" textAnchor="middle" fill="#b7d2cd" fontSize="11" fontFamily="var(--font-mono)">Next / Branch</text>

            <line x1="143" y1="70" x2="180" y2="70" stroke="#5cd0c8" strokeWidth="2.5" />

            <rect x="180" y="34" width="145" height="72" rx="8" fill="#17333d" stroke="#5cd0c8" strokeWidth="2" />
            <text x="252" y="65" textAnchor="middle" fill="#eef6f4" fontSize="13" fontFamily="var(--font-mono)" fontWeight="700">ROM (16-bit)</text>
            <text x="252" y="88" textAnchor="middle" fill="#b7d2cd" fontSize="10" fontFamily="var(--font-mono)">Opcode|RD|RS1|RS2|Imm</text>

            <line x1="325" y1="70" x2="365" y2="70" stroke="#f5b952" strokeWidth="2.5" />

            <rect x="365" y="34" width="155" height="72" rx="8" fill="#2b2210" stroke="#f5b952" strokeWidth="2" />
            <text x="442" y="65" textAnchor="middle" fill="#f5d88a" fontSize="13" fontFamily="var(--font-mono)" fontWeight="700">Control Decode</text>
            <text x="442" y="88" textAnchor="middle" fill="#eef6f4" fontSize="10" fontFamily="var(--font-mono)">ALUop, RegWrite, ImmSel</text>

            <rect x="180" y="148" width="160" height="80" rx="8" fill="#1f4f42" stroke="#38e59d" strokeWidth="2" />
            <text x="260" y="180" textAnchor="middle" fill="#eef6f4" fontSize="13" fontFamily="var(--font-mono)" fontWeight="700">Register File</text>
            <text x="260" y="204" textAnchor="middle" fill="#9fe0b5" fontSize="11" fontFamily="var(--font-mono)">R0, R1, R2, R3 (4-bit)</text>

            <line x1="340" y1="188" x2="395" y2="188" stroke="#38e59d" strokeWidth="2.5" />

            <rect x="395" y="148" width="155" height="80" rx="8" fill="#17333d" stroke="#38e59d" strokeWidth="2.5" />
            <text x="472" y="180" textAnchor="middle" fill="#eef6f4" fontSize="14" fontFamily="var(--font-mono)" fontWeight="700">4-Bit ALU</text>
            <text x="472" y="204" textAnchor="middle" fill="#5cd0c8" fontSize="11" fontFamily="var(--font-mono)">ADD, SUB, AND, OR, XOR</text>

            <line x1="550" y1="188" x2="600" y2="188" stroke="#38e59d" strokeWidth="2.5" />

            <rect x="600" y="148" width="130" height="80" rx="8" fill="#17333d" stroke="#5cd0c8" strokeWidth="2" />
            <text x="665" y="180" textAnchor="middle" fill="#eef6f4" fontSize="13" fontFamily="var(--font-mono)" fontWeight="700">Result &amp; Flags</text>
            <text x="665" y="204" textAnchor="middle" fill="#f5b952" fontSize="11" fontFamily="var(--font-mono)">Cout (C) | Zero (Z)</text>

            {/* Write-back bus */}
            <path d="M 665 228 L 665 248 L 260 248 L 260 228" fill="none" stroke="#9fe0b5" strokeWidth="2" />
            <text x="462" y="242" textAnchor="middle" fill="#9fe0b5" fontSize="10" fontFamily="var(--font-mono)">Write-Back Result Bus → RD</text>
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
