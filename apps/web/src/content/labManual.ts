import type { DataRecordRow, LabNotebookEntry } from '../types/domain';

export type GateKind = 'AND' | 'OR' | 'NOT' | 'NAND' | 'NOR' | 'XOR';

export interface GateGuideItem {
  ic: string;
  name: string;
  shortLabel: string;
  gateKind: GateKind;
  inputs: string[];
  equation: string;
  howItWorks: string;
  pinSummary: string;
  pinHighlights: string;
}

export const GATE_GUIDE_ITEMS: GateGuideItem[] = [
  {
    ic: '7408',
    name: 'Quad 2-Input AND Gate',
    shortLabel: '7408 (2-AND)',
    gateKind: 'AND',
    inputs: ['A', 'B'],
    equation: 'Y = A · B',
    howItWorks:
      'Output Y is HIGH (1) only when all inputs (A and B) are HIGH (1). If either input is 0, Y stays 0.',
    pinSummary: 'Pins: 1A=1, 1B=2, 1Y=3 | GND=7 | Vcc=14',
    pinHighlights: 'Quad 2-input TTL AND package (4 independent gates).',
  },
  {
    ic: '7432',
    name: 'Quad 2-Input OR Gate',
    shortLabel: '7432 (2-OR)',
    gateKind: 'OR',
    inputs: ['A', 'B'],
    equation: 'Y = A + B',
    howItWorks:
      'Output Y is HIGH (1) whenever at least one input (A or B) is HIGH (1). Y is 0 only when both inputs are 0.',
    pinSummary: 'Pins: 1A=1, 1B=2, 1Y=3 | GND=7 | Vcc=14',
    pinHighlights: 'Quad 2-input TTL OR package (4 independent gates).',
  },
  {
    ic: '7404',
    name: 'Hex Inverter (NOT Gate)',
    shortLabel: '7404 (NOT)',
    gateKind: 'NOT',
    inputs: ['A'],
    equation: "Y = A'",
    howItWorks:
      'Single-input inverter: outputs the logical complement of A (0 becomes 1, and 1 becomes 0).',
    pinSummary: 'Pins: 1A=1, 1Y=2, 2A=3, 2Y=4 | GND=7 | Vcc=14',
    pinHighlights: 'Hex inverter IC (6 independent NOT gates in a 14-pin DIP).',
  },
  {
    ic: '7400',
    name: 'Quad 2-Input NAND Gate',
    shortLabel: '7400 (2-NAND)',
    gateKind: 'NAND',
    inputs: ['A', 'B'],
    equation: "Y = (A · B)'",
    howItWorks:
      'Universal gate: output Y is LOW (0) only when both A and B are HIGH (1); for all other combinations Y is 1.',
    pinSummary: 'Pins: 1A=1, 1B=2, 1Y=3 | GND=7 | Vcc=14',
    pinHighlights: 'Quad 2-input TTL NAND package; used to build Master-Slave JK FFs in Exp 5.',
  },
  {
    ic: '7402',
    name: 'Quad 2-Input NOR Gate',
    shortLabel: '7402 (2-NOR)',
    gateKind: 'NOR',
    inputs: ['A', 'B'],
    equation: "Y = (A + B)'",
    howItWorks:
      'Universal gate: output Y is HIGH (1) only when both inputs A and B are LOW (0). Watch its reversed pin order (Pin 1 is output Y!).',
    pinSummary: 'Pins: 1Y=1, 1A=2, 1B=3 | GND=7 | Vcc=14',
    pinHighlights: 'Note: unlike 7400/7408/7432, Pin 1 is OUTPUT Y on the 7402.',
  },
  {
    ic: '7486',
    name: 'Quad 2-Input EX-OR Gate',
    shortLabel: '7486 (2-XOR)',
    gateKind: 'XOR',
    inputs: ['A', 'B'],
    equation: "Y = A ⊕ B = A'B + AB'",
    howItWorks:
      'Inequality / controlled-inverter gate: Y is HIGH (1) when A and B differ, and LOW (0) when they match. Used in Exp 1 (Add/Sub) and Exp 3.',
    pinSummary: 'Pins: 1A=1, 1B=2, 1Y=3 | GND=7 | Vcc=14',
    pinHighlights: 'Quad 2-input EX-OR; flips bits B3..B0 when Cin=1 in Exp 1.',
  },
  {
    ic: '7411',
    name: 'Triple 3-Input AND Gate',
    shortLabel: '7411 (3-AND)',
    gateKind: 'AND',
    inputs: ['A', 'B', 'C'],
    equation: 'Y = A · B · C',
    howItWorks:
      'Output Y is HIGH (1) only when all three inputs A, B, and C are HIGH (1).',
    pinSummary: 'Pins: 1A=1, 1B=2, 1C=13, 1Y=12 | GND=7 | Vcc=14',
    pinHighlights: 'Triple 3-input AND (3 gates per 14-pin package).',
  },
  {
    ic: '7421',
    name: 'Dual 4-Input AND Gate',
    shortLabel: '7421 (4-AND)',
    gateKind: 'AND',
    inputs: ['A', 'B', 'C', 'D'],
    equation: 'Y = A · B · C · D',
    howItWorks:
      'Output Y is HIGH (1) only when all four inputs A, B, C, and D are HIGH (1).',
    pinSummary: 'Pins: 1A=1, 1B=2, NC=3, 1C=4, 1D=5, 1Y=6 | GND=7 | Vcc=14',
    pinHighlights: 'Dual 4-input AND (Pins 3 and 11 are Not Connected).',
  },
  {
    ic: '7410',
    name: 'Triple 3-Input NAND Gate',
    shortLabel: '7410 (3-NAND)',
    gateKind: 'NAND',
    inputs: ['A', 'B', 'C'],
    equation: "Y = (A · B · C)'",
    howItWorks:
      'Output Y is LOW (0) only when all three inputs A, B, and C are HIGH (1). Used in Exp 3 and Exp 5 (Master-Slave JK input stages).',
    pinSummary: 'Pins: 1A=1, 1B=2, 1C=13, 1Y=12 | GND=7 | Vcc=14',
    pinHighlights: 'Triple 3-input NAND package.',
  },
  {
    ic: '7420',
    name: 'Dual 4-Input NAND Gate',
    shortLabel: '7420 (4-NAND)',
    gateKind: 'NAND',
    inputs: ['A', 'B', 'C', 'D'],
    equation: "Y = (A · B · C · D)'",
    howItWorks:
      'Output Y is LOW (0) only when all four inputs A, B, C, and D are HIGH (1). Used to combine active-LOW minterms in Exp 4 (74139) and reset/load in Exp 6.',
    pinSummary: 'Pins: 1A=1, 1B=2, NC=3, 1C=4, 1D=5, 1Y=6 | GND=7 | Vcc=14',
    pinHighlights: 'Dual 4-input NAND package (Pins 3 and 11 are Not Connected).',
  },
];

export function evaluateGate(kind: GateKind, values: number[]): number {
  if (kind === 'NOT') return values[0] ? 0 : 1;
  if (kind === 'AND') return values.every((v) => v === 1) ? 1 : 0;
  if (kind === 'OR') return values.some((v) => v === 1) ? 1 : 0;
  if (kind === 'NAND') return values.every((v) => v === 1) ? 0 : 1;
  if (kind === 'NOR') return values.some((v) => v === 1) ? 0 : 1;
  const ones = values.reduce((acc, v) => acc + (v ? 1 : 0), 0);
  return ones % 2 === 1 ? 1 : 0;
}

export interface CircuitDownload {
  label: string;
  href: string;
  description: string;
}

export interface LabManualExperiment {
  key: string;
  passportId: number;
  code: string;
  navLabel: string;
  title: string;
  icsUsed: string;
  aim: string;
  components: Array<{ item: string; spec: string; qty: string }>;
  procedure: string[];
  theoryNotes: string[];
  highlightsTitle: string;
  highlights: string[];
  circFiles: CircuitDownload[];
  interactiveKind: 'none' | 'registers' | 'counters' | 'cpu';
  pinQuizIds: string[];
  truthTableId: string;
  vivaFilter: string[];
  defaultSheetRows: DataRecordRow[];
  notebookTemplate: Omit<LabNotebookEntry, 'id' | 'date' | 'updatedAt' | 'status' | 'observations' | 'results'>;
}

export const LAB_MANUAL_EXPERIMENTS: LabManualExperiment[] = [
  {
    key: 'exp-1',
    passportId: 1,
    code: 'Exp 01',
    navLabel: 'Exp 1 · 7483 Excess-3',
    title: 'Realization of Excess-3 Code Converter with Parallel Adder & Subtractor using IC 7483',
    icsUsed: 'IC 7483, IC 7486',
    aim: 'To design an Excess-3 / BCD code converter and 4-bit parallel adder/subtractor using IC 7483 (74283) and verify the truth table.',
    components: [
      { item: '4-Bit Parallel Adder', spec: 'IC 7483 (Vcc=Pin 5, GND=Pin 12)', qty: '1 No' },
      { item: '2-Input EX-OR Gate', spec: 'IC 7486', qty: '1 No' },
      { item: 'Digital Trainer Kit & Patch Cables', spec: 'Power + Switches + LEDs', qty: '1 No, 20 cables' },
    ],
    procedure: [
      'Verify the IC 7483 and IC 7486 pinouts (note non-corner Vcc=Pin 5, GND=Pin 12 on 7483).',
      'Tie A3..A0 to fixed 0011 (decimal 3) for code conversion, and feed B3..B0 through 7486 XOR gates controlled by Cin.',
      'Set Cin = 0 for BCD → Excess-3 (adds 0011), or Cin = 1 for Excess-3 → BCD (subtracts 0011 via 2s complement).',
      'Test manual arithmetic cases (40+59, 79h+AFh, 67−48, 0xA3−0xBC) and record S3..S0 & Cout.',
    ],
    theoryNotes: [
      'Control input Cin = 0 passes B unchanged so 7483 computes A + B; Cin = 1 inverts B via XOR gates and adds +1 carry to compute A + B′ + 1 = A − B.',
      'Note on subtraction: the carry-out (Cout) produced by 7483 is inverted relative to borrow (Cout = 1 indicates no borrow / positive result).',
    ],
    highlightsTitle: 'Manual Arithmetic & Code Conversion Tasks',
    highlights: [
      'Example 1 (Add): 40 + 59 (BCD)',
      'Example 2 (Hex Add): 0x79 + 0xAF',
      'Example 3 (Sub): 67 − 48',
      'Example 4 (Hex Sub): 0xA3 − 0xBC',
      'BCD (0000–1001) ↔ Excess-3 (0011–1100)',
    ],
    circFiles: [],
    interactiveKind: 'none',
    pinQuizIds: ['PIN-7483-1', 'PIN-7400-1'],
    truthTableId: 'PRELAB-EXP1-XS3',
    vivaFilter: ['7483', '74xx'],
    defaultSheetRows: [
      { inputs: 'Cin=0, B=0000 (0)', expectedOutput: '0011 (3)', observedOutput: '' },
      { inputs: 'Cin=0, B=0101 (5)', expectedOutput: '1000 (8)', observedOutput: '' },
      { inputs: 'Cin=0, B=1001 (9)', expectedOutput: '1100 (12)', observedOutput: '' },
      { inputs: 'Cin=1, E=0011 (3)', expectedOutput: '0000 (0)', observedOutput: '' },
      { inputs: 'Cin=1, E=1100 (12)', expectedOutput: '1001 (9)', observedOutput: '' },
    ],
    notebookTemplate: {
      experimentNumber: 'Exp 01',
      experimentTitle: 'Excess-3 Code Converter & Parallel Adder/Subtractor (IC 7483)',
      icsUsed: 'IC 7483, IC 7486',
      aim: 'To design and verify BCD↔Excess-3 code conversion and 4-bit parallel addition/subtraction using IC 7483 and IC 7486.',
      components: 'IC 7483 (1), IC 7486 (1), Digital Trainer Kit & 20 Patch Cables',
      circuitDetails:
        'IC 7483: Vcc = Pin 5, GND = Pin 12, Cin = Pin 13, Cout = Pin 14. Tie A3..A0 = 0011. Feed B3..B0 via 7486 XOR gates controlled by Cin (Cin=0 → BCD+3; Cin=1 → Excess-3 − 3).',
      truthTableNotes:
        'BCD (0..9) -> Excess-3 (3..12):\n0000->0011 | 0001->0100 | 0010->0101 | 0011->0110 | 0100->0111\n0101->1000 | 0110->1001 | 0111->1010 | 1000->1011 | 1001->1100\nArithmetic examples: 40+59, 0x79+0xAF, 67-48, 0xA3-0xBC',
    },
  },
  {
    key: 'exp-2',
    passportId: 2,
    code: 'Exp 02',
    navLabel: 'Exp 2 · 74153 Adder/Sub',
    title: 'Realization of Full Adder and Full Subtractor using Multiplexers (IC 74153)',
    icsUsed: 'IC 74153, IC 7404',
    aim: 'To realize combinational Full Adder (Sum, Carry) and Full Subtractor (Diff, Borrow) circuits using the dual 4:1 multiplexer IC 74153.',
    components: [
      { item: 'Dual 4-to-1 Multiplexer', spec: 'IC 74153 (Vcc=Pin 16, GND=Pin 8)', qty: '1 No' },
      { item: 'Hex Inverter (NOT)', spec: 'IC 7404', qty: '1 No' },
      { item: 'Digital Trainer Kit & Patch Cables', spec: 'Power + Switches + LEDs', qty: '1 No, 20 cables' },
    ],
    procedure: [
      'Insert IC 74153 & IC 7404; connect Vcc (Pin 16 / Pin 14) and GND (Pin 8 / Pin 7), and tie active-LOW enables Ea (Pin 1) & Eb (Pin 15) to GND (0).',
      'Connect A to S1 (Pin 2) and B to S0 (Pin 14); generate C′ using IC 7404.',
      'For Full Adder: wire MUX A (Sum) I0a=C, I1a=C′, I2a=C′, I3a=C; MUX B (Carry) I0b=0, I1b=C, I2b=C, I3b=1.',
      'For Full Subtractor: wire MUX A (Diff) I0a=C, I1a=C′, I2a=C′, I3a=C; MUX B (Borrow) I0b=C, I1b=1, I2b=0, I3b=C.',
    ],
    theoryNotes: [
      'IC 74153 shares select lines S1 (A) and S0 (B) internally across MUX A and MUX B, enabling simultaneous Sum/Carry or Diff/Borrow generation from one chip.',
      'Tabular method expresses each output as a function of the 3rd variable (C) across the 4 (A,B) combinations.',
    ],
    highlightsTitle: 'Tabular Selection Lines (A=S1, B=S0)',
    highlights: [
      'Full Adder Sum (Ya): I0a=C, I1a=C′, I2a=C′, I3a=C',
      'Full Adder Carry (Yb): I0b=0, I1b=C, I2b=C, I3b=1',
      'Full Subtractor Diff (Ya): I0a=C, I1a=C′, I2a=C′, I3a=C',
      'Full Subtractor Borrow (Yb): I0b=C, I1b=1, I2b=0, I3b=C',
    ],
    circFiles: [],
    interactiveKind: 'none',
    pinQuizIds: ['PIN-74153-1', 'PIN-7400-1'],
    truthTableId: 'PRELAB-74153-MUX',
    vivaFilter: ['74153', '74xx'],
    defaultSheetRows: [
      { inputs: 'A=0, B=0, C=0', expectedOutput: 'Sum=0 Carry=0 | Diff=0 Borrow=0', observedOutput: '' },
      { inputs: 'A=0, B=1, C=1', expectedOutput: 'Sum=0 Carry=1 | Diff=0 Borrow=1', observedOutput: '' },
      { inputs: 'A=1, B=0, C=0', expectedOutput: 'Sum=1 Carry=0 | Diff=1 Borrow=0', observedOutput: '' },
      { inputs: 'A=1, B=1, C=1', expectedOutput: 'Sum=1 Carry=1 | Diff=1 Borrow=1', observedOutput: '' },
    ],
    notebookTemplate: {
      experimentNumber: 'Exp 02',
      experimentTitle: 'Full Adder & Full Subtractor using IC 74153 Multiplexer',
      icsUsed: 'IC 74153, IC 7404',
      aim: 'To realize Full Adder and Full Subtractor circuits using dual 4-to-1 MUX IC 74153 and NOT gate IC 7404.',
      components: 'IC 74153 (1), IC 7404 (1), Digital Trainer Kit & 20 Patch Cables',
      circuitDetails:
        'Connect Ea (Pin 1) & Eb (Pin 15) = 0, S1 = A (Pin 2), S0 = B (Pin 14).\nAdder: MUX A I=[C, C\', C\', C] -> Ya=Sum; MUX B I=[0, C, C, 1] -> Yb=Carry.\nSubtractor: MUX A I=[C, C\', C\', C] -> Ya=Diff; MUX B I=[C, 1, 0, C] -> Yb=Borrow.',
      truthTableNotes:
        'A B C | Sum Carry | Diff Borrow\n0 0 0 |  0    0   |  0     0\n0 0 1 |  1    0   |  1     1\n0 1 0 |  1    0   |  1     1\n0 1 1 |  0    1   |  0     1\n1 0 0 |  1    0   |  1     0\n1 0 1 |  0    1   |  0     0\n1 1 0 |  0    1   |  0     0\n1 1 1 |  1    1   |  1     1',
    },
  },
  {
    key: 'exp-3',
    passportId: 3,
    code: 'Exp 03',
    navLabel: 'Exp 3 · Comparator',
    title: 'Design & Realization of 1-Bit and 2-Bit Magnitude Comparator using Basic Gates',
    icsUsed: 'IC 7408, IC 7400, IC 7410, IC 7404, IC 7486',
    aim: 'To design and verify 1-bit and 2-bit magnitude comparators indicating A < B, A = B, and A > B using basic logic gates.',
    components: [
      { item: '2-Input AND / XOR / NOT', spec: 'IC 7408, IC 7486, IC 7404', qty: '1 No each' },
      { item: '2-Input & 3-Input NAND', spec: 'IC 7400, IC 7410', qty: '1 No each' },
      { item: 'Digital Trainer Kit & Patch Cables', spec: 'Power + Switches + LEDs', qty: '1 No, 20 cables' },
    ],
    procedure: [
      'Derive the truth table and K-maps for 1-bit comparison (A, B) -> (A<B, A=B, A>B).',
      'Wire the 1-bit comparator (A>B = A·B′, A=B = (A⊕B)′, A<B = A′·B) and verify all 4 combinations.',
      'Derive the 16-row truth table and 4-variable K-maps for 2-bit numbers A1A0 and B1B0.',
      'Wire the 2-bit NAND/XNOR/AND logic diagram and verify all 16 combinations on LEDs.',
    ],
    theoryNotes: [
      '1-Bit Expressions: A>B = A·B′, A<B = A′·B, A=B = (A⊕B)′ = A′B′ + AB.',
      '2-Bit Expressions: Let x1 = (A1⊕B1)′, x0 = (A0⊕B0)′. Then (A=B) = x1·x0; (A>B) = A1B1′ + x1·A0B0′; (A<B) = A1′B1 + x1·A0′B0.',
    ],
    highlightsTitle: 'Comparator Boolean Equations',
    highlights: [
      '1-Bit: A>B = AB′, A=B = A⊙B, A<B = A′B',
      '2-Bit (A=B): ((A1⊕B1)′) · ((A0⊕B0)′)',
      '2-Bit (A>B): A1B1′ + (A1⊙B1)·A0B0′',
      '2-Bit (A<B): A1′B1 + (A1⊙B1)·A0′B0',
    ],
    circFiles: [],
    interactiveKind: 'none',
    pinQuizIds: ['PIN-7400-1'],
    truthTableId: 'PRELAB-EXP3-CMP1',
    vivaFilter: ['74xx'],
    defaultSheetRows: [
      { inputs: 'A=00, B=00', expectedOutput: 'A<B=0, A=B=1, A>B=0', observedOutput: '' },
      { inputs: 'A=01, B=10', expectedOutput: 'A<B=1, A=B=0, A>B=0', observedOutput: '' },
      { inputs: 'A=10, B=01', expectedOutput: 'A<B=0, A=B=0, A>B=1', observedOutput: '' },
      { inputs: 'A=11, B=10', expectedOutput: 'A<B=0, A=B=0, A>B=1', observedOutput: '' },
    ],
    notebookTemplate: {
      experimentNumber: 'Exp 03',
      experimentTitle: '1-Bit and 2-Bit Magnitude Comparator using Basic Gates',
      icsUsed: 'IC 7408, IC 7400, IC 7410, IC 7404, IC 7486',
      aim: 'To design and realize 1-bit and 2-bit magnitude comparators using basic TTL logic gates.',
      components: 'IC 7408 (1), IC 7400 (1), IC 7410 (1), IC 7404 (1), IC 7486 (1), Trainer Kit',
      circuitDetails:
        '1-Bit: A>B = A·B\', A=B = (A⊕B)\', A<B = A\'·B.\n2-Bit: A=B = (A1⊙B1)(A0⊙B0); A>B = A1B1\' + (A1⊙B1)A0B0\'; A<B = A1\'B1 + (A1⊙B1)A0\'B0.',
      truthTableNotes:
        '1-Bit: 00->Eq=1 | 01->Lt=1 | 10->Gt=1 | 11->Eq=1\n2-Bit (16 states A1A0 vs B1B0): Eq=1 iff A1=B1 & A0=B0.',
    },
  },
  {
    key: 'exp-4',
    passportId: 4,
    code: 'Exp 04',
    navLabel: 'Exp 4 · 74139 / 7447 / 74147',
    title: 'Binary↔Gray (IC 74139), 7-Segment Decoder (IC 7447) & Priority Encoder (IC 74147)',
    icsUsed: 'IC 74139, IC 7420, IC 7404, IC 7447, IC 74147',
    aim: 'To realize Binary-to-Gray conversion using IC 74139, BCD-to-7-segment display using IC 7447, and 9-to-4 priority encoding using IC 74147.',
    components: [
      { item: 'Dual 2-to-4 Decoder / 4-Input NAND', spec: 'IC 74139, IC 7420, IC 7404', qty: '1 No each' },
      { item: 'BCD to 7-Segment Decoder + CA Display', spec: 'IC 7447 + Common Anode LED', qty: '1 No each' },
      { item: '9-to-4 Priority Encoder', spec: 'IC 74147', qty: '1 No' },
    ],
    procedure: [
      'Exp 4a (74139): Connect B2 through 7404 to split active-LOW enables E1 & E2; use 7420 4-input NAND gates to combine active-LOW minterms for G0 and G1 (G2 = B2).',
      'Exp 4b (7447): Tie /LT (Pin 3), /BI-RBO (Pin 4), and /RBI (Pin 5) to +5V; drive Common Anode segments a–g (Pins 9–15) and verify digits 0–9.',
      'Exp 4c (74147): Apply active-LOW inputs 1–9 and confirm highest-priority LOW input determines active-LOW BCD outputs D C B A.',
    ],
    theoryNotes: [
      '3-Bit Binary to Gray minterms: G2 = B2 = ∑m(4,5,6,7); G1 = B2⊕B1 = ∑m(2,3,4,5); G0 = B1⊕B0 = ∑m(1,2,5,6).',
      'IC 7447 outputs active-LOW signals (0 turns segment ON on Common Anode). IC 74147 has active-LOW inputs (9 highest priority) and active-LOW BCD outputs.',
    ],
    highlightsTitle: 'Exp 4 Quick Reference',
    highlights: [
      'G2 = B2 | G1 = ∑m(2,3,4,5) | G0 = ∑m(1,2,5,6)',
      '7447 Pins 3 (/LT), 4 (/BI), 5 (/RBI) tied HIGH (+5V) for normal 0–9 display',
      '74147 all inputs HIGH → outputs DCBA = 1111 (implied 0)',
    ],
    circFiles: [],
    interactiveKind: 'none',
    pinQuizIds: ['PIN-74139-1', 'PIN-7447-1'],
    truthTableId: 'PRELAB-7447-SEGA',
    vivaFilter: ['7447', '74139', '74xx'],
    defaultSheetRows: [
      { inputs: '74139 B=101 (5)', expectedOutput: 'Gray G=111', observedOutput: '' },
      { inputs: '7447 DCBA=0000 (0)', expectedOutput: 'abcdefg = 0000001', observedOutput: '' },
      { inputs: '7447 DCBA=0100 (4)', expectedOutput: 'abcdefg = 1001100', observedOutput: '' },
      { inputs: '74147 Input 9=0 (rest X)', expectedOutput: 'Active-LOW DCBA = 0110 (9\')', observedOutput: '' },
    ],
    notebookTemplate: {
      experimentNumber: 'Exp 04',
      experimentTitle: 'Binary-to-Gray (74139), 7-Segment (7447) & Priority Encoder (74147)',
      icsUsed: 'IC 74139, IC 7420, IC 7404, IC 7447, IC 74147',
      aim: 'To implement 3-bit Binary↔Gray conversion (IC 74139), BCD-to-7-segment display (IC 7447), and 9-to-4 priority encoding (IC 74147).',
      components: 'IC 74139 (1), IC 7420 (1), IC 7404 (1), IC 7447 (1), CA 7-Seg Display (1), IC 74147 (1)',
      circuitDetails:
        '74139: 3-to-8 decoder via B2 inverter; G0 = m(1,2,5,6), G1 = m(2,3,4,5) via 7420 NAND.\n7447: Pins 3,4,5=+5V; active-LOW outputs a..g drive Common Anode LED.\n74147: Active-LOW decimal 1..9 inputs (9 highest priority) -> active-LOW BCD.',
      truthTableNotes:
        '7447 Active-LOW a..g: 0=0000001 | 1=1001111 | 2=0010010 | 3=0000110 | 4=1001100 | 5=0100100 | 6=0100000 | 7=0001111 | 8=0000000 | 9=0000100',
    },
  },
  {
    key: 'exp-5',
    passportId: 5,
    code: 'Exp 05',
    navLabel: 'Exp 5 · MS-JK FF',
    title: 'Design & Realization of Master-Slave J-K Flip-Flop using NAND Gates (IC 7400/7410 & 7476)',
    icsUsed: 'IC 7400, IC 7410, IC 7476',
    aim: 'To realize and verify the truth table of a Master-Slave J-K Flip-Flop using NAND gates (7410, 7400) and compare with IC 7476.',
    components: [
      { item: 'Dual J-K Flip-Flop', spec: 'IC 7476 (Vcc=Pin 5, GND=Pin 13)', qty: '1 No' },
      { item: '2-Input NAND Gate', spec: 'IC 7400', qty: '1 No' },
      { item: '3-Input NAND Gate', spec: 'IC 7410', qty: '2 No' },
      { item: 'Digital Trainer Kit & Patch Cables', spec: 'Power + Clock + LEDs', qty: '1 No, 35 cables' },
    ],
    procedure: [
      'Construct the Master-Slave J-K circuit using two 7410 ICs and one 7400 IC (inverter for slave clock + cross-coupled latches).',
      'Keep active-LOW Preset (/PRE) and Clear (/CLR) at logic HIGH (1) for synchronous operation.',
      'Apply J, K combinations (00, 01, 10, 11), pulse CLK, and verify Qs and Qs′.',
      'Test asynchronous /PRE and /CLR overrides and convert the MS-JK FF to D and T flip-flops.',
    ],
    theoryNotes: [
      'When CLK = 1, Master responds to J, K while Slave is isolated (slave clock = 0). When CLK drops to 0, Master locks and Slave copies Master state Qm → Qs.',
      'Master-Slave eliminates race-around condition when J = K = 1.',
    ],
    highlightsTitle: 'J-K Characteristic & D/T Conversions',
    highlights: [
      'J=0, K=0 → Hold (Qn) | J=0, K=1 → Reset (0)',
      'J=1, K=0 → Set (1) | J=1, K=1 → Toggle (Qn′)',
      'D FF from JK: tie K = D′ (inverter between J and K)',
      'T FF from JK: tie J = K = T',
    ],
    circFiles: [],
    interactiveKind: 'none',
    pinQuizIds: ['PIN-7476-1', 'PIN-7400-1'],
    truthTableId: 'PRELAB-7476-FF',
    vivaFilter: ['7476', '74xx'],
    defaultSheetRows: [
      { inputs: '/PRE=0, /CLR=1 (Async)', expectedOutput: 'Qs=1, Qs\'=0 (Preset)', observedOutput: '' },
      { inputs: '/PRE=1, /CLR=1, J=0, K=0, CLK↓', expectedOutput: 'No Change (Qn)', observedOutput: '' },
      { inputs: '/PRE=1, /CLR=1, J=0, K=1, CLK↓', expectedOutput: 'Reset (0)', observedOutput: '' },
      { inputs: '/PRE=1, /CLR=1, J=1, K=0, CLK↓', expectedOutput: 'Set (1)', observedOutput: '' },
      { inputs: '/PRE=1, /CLR=1, J=1, K=1, CLK↓', expectedOutput: 'Toggle (Qn\')', observedOutput: '' },
    ],
    notebookTemplate: {
      experimentNumber: 'Exp 05',
      experimentTitle: 'Master-Slave J-K Flip-Flop using NAND Gates & IC 7476',
      icsUsed: 'IC 7400, IC 7410, IC 7476',
      aim: 'To design and verify a Master-Slave J-K Flip-Flop using 2-input (7400) and 3-input (7410) NAND gates and IC 7476.',
      components: 'IC 7476 (1), IC 7400 (1), IC 7410 (2), Digital Trainer Kit & 35 Patch Cables',
      circuitDetails:
        'Master stage enabled on CLK=1; 7400 inverter feeds CLK\' to Slave stage so Slave updates cleanly on falling edge. /PRE & /CLR = 1 during normal clocked testing; D FF via K=D\', T FF via J=K=T.',
      truthTableNotes:
        'CLK | J K | Qn+1\n ↓  | 0 0 | Qn (Hold)\n ↓  | 0 1 | 0 (Reset)\n ↓  | 1 0 | 1 (Set)\n ↓  | 1 1 | Qn\' (Toggle)',
    },
  },
  {
    key: 'exp-6',
    passportId: 6,
    code: 'Exp 06',
    navLabel: 'Exp 6 · 74192 & Shift Reg',
    title: 'Programmable Up/Down Counter (IC 74192) & Universal Shift Register / Ring / Johnson Counters',
    icsUsed: 'IC 74192, IC 7404, IC 7420, D Flip-Flops (registers.circ & lab.circ)',
    aim: 'To realize Mod-10/Mod-6/Mod-4 Up/Down counters using IC 74192, and design a 4-bit Universal Shift Register (SISO, SIPO, PISO, PIPO), Ring Counter, and Johnson Counter in Logisim.',
    components: [
      { item: 'Decade Up/Down Counter', spec: 'IC 74192 (Vcc=Pin 16, GND=Pin 8)', qty: '1 No' },
      { item: 'NOT & 4-Input NAND', spec: 'IC 7404, IC 7420', qty: '1 No each' },
      { item: 'Logisim Circuits', spec: 'registers.circ & lab.circ (D FFs + 4:1 MUX)', qty: 'Simulator' },
    ],
    procedure: [
      'Exp 6a (74192): Clear counter (CLR=1→0); pulse CLKU (Pin 5) with CLKD=1 for Up count, or pulse CLKD (Pin 4) with CLKU=1 for Down count.',
      'For Mod-6 (2→7) set P3..P0=0010 and decode state 8 via 7420 to /LOAD; for Mod-4 (8→5) set P3..P0=1000 and decode state 4 to /LOAD.',
      'Exp 6b (registers.circ & lab.circ): Open the Logisim files to verify SISO, SIPO, PISO, PIPO and the 4-mode Universal Shift Register.',
      'Verify Ring Counter (preload 1000, Q0→D3, 4 states) and Johnson Counter (preload 0000, Q0′→D3, 8 states).',
    ],
    theoryNotes: [
      'In registers.circ, four D Flip-Flops + 4:1 multiplexers implement Hold, Shift Right, Shift Left, and Parallel Load modes.',
      'Ring Counter circulates N states (4 states for 4 FFs); Johnson (Twisted Ring) feeds Q0′ back to D3 for 2N = 8 unique states.',
    ],
    highlightsTitle: 'Logisim Circuits Included (registers.circ & lab.circ)',
    highlights: [
      'registers.circ: SISO (1010), SIPO (1100), PISO/PIPO, 4-bit USR (4 modes)',
      'lab.circ: 4-bit Universal Shift Register with M[1:0], P3..P0, SIL',
      'Mod-6 Up (2→7) & Mod-4 Down (8→5) on IC 74192',
    ],
    circFiles: [
      {
        label: 'Download registers.circ',
        href: '/circuits/registers.circ',
        description: 'SISO, SIPO, PISO, PIPO & 4-bit Universal Shift Register (Exp 6b)',
      },
      {
        label: 'Download lab.circ',
        href: '/circuits/lab.circ',
        description: 'Universal Shift Register + Flip-Flop Counters (Exp 6b & Exp 7)',
      },
    ],
    interactiveKind: 'registers',
    pinQuizIds: ['PIN-74192-1'],
    truthTableId: 'PRELAB-74192-COUNT',
    vivaFilter: ['74192', '74xx'],
    defaultSheetRows: [
      { inputs: 'USR Mode=Parallel Load (1000)', expectedOutput: 'Q3..Q0 = 1000', observedOutput: '' },
      { inputs: 'Ring Clk 1..3 (after 1000)', expectedOutput: '0100 → 0010 → 0001', observedOutput: '' },
      { inputs: 'Johnson Clk 1..4 (after 0000)', expectedOutput: '1000 → 1100 → 1110 → 1111', observedOutput: '' },
      { inputs: '74192 Mod-6 Preset 0010', expectedOutput: '2→3→4→5→6→7→2', observedOutput: '' },
    ],
    notebookTemplate: {
      experimentNumber: 'Exp 06',
      experimentTitle: 'Up/Down Counter (74192) & Universal Shift Register / Ring / Johnson',
      icsUsed: 'IC 74192, IC 7404, IC 7420, D FFs (registers.circ, lab.circ)',
      aim: 'To verify programmable Up/Down counting using IC 74192 and SISO/SIPO/PISO/PIPO, Ring, and Johnson counters using Logisim.',
      components: 'IC 74192 (1), IC 7404 (1), IC 7420 (1), Logisim-evolution (registers.circ, lab.circ)',
      circuitDetails:
        '74192: CLR=Pin 14, /LOAD=Pin 11, CLKU=Pin 5, CLKD=Pin 4. Mod-6 (2->7) & Mod-4 (8->5) decode stop state to /LOAD.\nShift Register (registers.circ): 4 D Flip-Flops + 4x 4:1 Muxes. Ring: D3=Q0; Johnson: D3=Q0\'.',
      truthTableNotes:
        'Ring (preload 1000): 1000 -> 0100 -> 0010 -> 0001 -> 1000\nJohnson (preload 0000): 0000 -> 1000 -> 1100 -> 1110 -> 1111 -> 0111 -> 0011 -> 0001 -> 0000',
    },
  },
  {
    key: 'exp-7',
    passportId: 7,
    code: 'Exp 07',
    navLabel: 'Exp 7 · Mod-N Sync',
    title: 'Design of Mod-N Synchronous Counters using JK/D/T Flip-Flops (Simulator)',
    icsUsed: 'J-K / T Flip-Flops, AND, OR Gates (lab.circ)',
    aim: 'To design and test a synchronous Decade (Mod-10) counter and a custom sequence 4-6-7-3-1-4 synchronous counter with lockout avoidance.',
    components: [
      { item: 'JK / T / D Flip-Flops & Gates', spec: 'AND, OR, NOT Gates', qty: 'Simulator' },
      { item: 'Logisim Circuit File', spec: 'lab.circ (Sequential Counter Designs)', qty: 'Simulator' },
    ],
    procedure: [
      'Draw the 10-state transition diagram (0000 → 1001 → 0000) and derive JK excitation table + K-maps.',
      'Simplify Decade Counter inputs: J0=1, K0=1, J1=Q3′Q0, K1=Q3′Q0, J2=Q1Q0, K2=Q1Q0, J3=Q2Q1Q0, K3=Q0.',
      'For sequence 4-6-7-3-1-4: force unused states (5→6, 2→3, 0→1) to prevent lockout.',
      'Simulate all states in Logisim (lab.circ) and verify transition sequence on LEDs Q3..Q0 / Q2..Q0.',
    ],
    theoryNotes: [
      'In a synchronous counter, all flip-flops share a common clock pulse, eliminating cumulative ripple delay.',
      'Lockout prevention maps every unused binary state into the valid loop so power-on noise cannot trap the counter.',
    ],
    highlightsTitle: 'Synchronous Counter Equations (from Manual)',
    highlights: [
      'Mod-10 Decade: J0=1, K0=1, J1=K1=Q3′Q0, J2=K2=Q1Q0',
      '4-6-7-3-1-4 Loop: J2=Q1′Q0, K2=Q1Q0, J1=Q2, K1=Q2′Q0, J0=Q2′+Q1, K0=Q1′',
      'Lockout Recovery: 0→1, 2→3, 5→6',
    ],
    circFiles: [
      {
        label: 'Download lab.circ',
        href: '/circuits/lab.circ',
        description: 'Flip-Flop Sequential Counters used in Exp 7',
      },
    ],
    interactiveKind: 'counters',
    pinQuizIds: ['PIN-7476-1'],
    truthTableId: 'PRELAB-EXP7-LOCKOUT',
    vivaFilter: ['7476', '74xx'],
    defaultSheetRows: [
      { inputs: 'Decade: Present 0111 (7)', expectedOutput: 'Next 1000 (8)', observedOutput: '' },
      { inputs: 'Decade: Present 1001 (9)', expectedOutput: 'Next 0000 (0)', observedOutput: '' },
      { inputs: 'Seq 4-6-7-3-1: State 100 (4)', expectedOutput: 'Next 110 (6)', observedOutput: '' },
      { inputs: 'Unused State 000 / 010 / 101', expectedOutput: 'Recovers to 001 / 011 / 110', observedOutput: '' },
    ],
    notebookTemplate: {
      experimentNumber: 'Exp 07',
      experimentTitle: 'Mod-N & Custom Sequence (4-6-7-3-1) Synchronous Counters',
      icsUsed: 'JK/T Flip-Flops, AND, OR Gates (lab.circ)',
      aim: 'To design, minimize with K-maps, and simulate a synchronous Mod-10 Decade counter and a 4-6-7-3-1-4 counter with lockout recovery.',
      components: 'JK/T Flip-Flops, AND/OR Gates, Logisim Simulator (lab.circ)',
      circuitDetails:
        'Common CLK across all flip-flops.\nCustom sequence 4-6-7-3-1-4 (0->1, 2->3, 5->6):\nJ2=Q1\'Q0, K2=Q1Q0 | J1=Q2, K1=Q2\'Q0 | J0=Q2\'+Q1, K0=Q1\'.',
      truthTableNotes:
        'Loop: 4(100) -> 6(110) -> 7(111) -> 3(011) -> 1(001) -> 4(100)\nUnused recovery: 0(000)->1(001), 2(010)->3(011), 5(101)->6(110)',
    },
  },
  {
    key: 'exp-8-10',
    passportId: 8,
    code: 'Exp 08–10',
    navLabel: 'Exp 8, 9 & 10 · 4-Bit CPU Design',
    title: 'Experiments 8, 9 & 10: 4-Bit CPU Design (ALU, Register File, Control Unit & Assembly)',
    icsUsed: 'Logisim CPU.circ (ALU, REGFILE R0–R7, 16-bit ROM, IR, PC)',
    aim: 'Design and simulate a 4-bit Harvard & Multiple-Bus RISC CPU in Logisim supporting 256-word code memory, 16-bit IR, 8 registers (R0–R7), 4-bit ALU, and Assembly Programs 1–4.',
    components: [
      { item: 'Logisim CPU Project', spec: 'CPU.circ (ALU, REGFILE, main, main2)', qty: '1 file' },
      { item: 'ALU + Register File (Exp 8)', spec: 'Adder, AND, OR, XOR + 8× 4-bit Registers', qty: 'Subcircuits' },
      { item: 'Memory & Control (Exp 9)', spec: '8-bit PC Counter, 16-bit ROM, IR Splitter', qty: 'Datapath' },
      { item: 'Assembly Programs (Exp 10)', spec: 'Programs 1–4 (MOV, ADD, AND, OR, XOR)', qty: '4 programs' },
    ],
    procedure: [
      'Exp 8 (ALU & REGFILE in CPU.circ): Inspect subcircuit REGFILE (Demux write on RD + Dual Mux read ports RA→A, RB→B) and ALU (OP: 00=ADD, 01=AND, 10=OR, 11=XOR).',
      'Exp 9 (Memory & Control in CPU.circ): Trace 8-bit PC Counter → 16-bit ROM → 16-bit IR → Splitter extracting RD[3], RB[3], RA[3], OP[2], NUM[4] plus MOV & DATA control signals.',
      'Exp 10 (Execution): Load the machine code into ROM (e.g. c012 c024 00a6 10a5 20a7 30a0) or step Manual Programs 1–4 and observe R0–R7 / Hex Displays.',
    ],
    theoryNotes: [
      'CPU.circ separates Instruction Memory (16-bit ROM) from 4-bit register data buses (Bus A, Bus B, Bus C) using tri-state Controlled Buffers.',
      'Lecture walkthroughs: Dr. K Badarinath "Logisim 4 bit CPU Design Lecture #1" and "Lecture #2" are also linked in Unit 5 Learn tab.',
    ],
    highlightsTitle: 'Manual Assembly Programs (Page 47)',
    highlights: [
      'Prog 1: MOV #5,R0 | MOV #4,R1 | MOV #A,R2 | ADD R0,R1,R3 | AND R3,R2,R4',
      'Prog 2: MOV #3,R1 | MOV #2,R2 | ADD R1,R2,R4 | ADD R1,R2,R5 | OR R1,R2,R6',
      'Prog 3: MOV #4,R1 | MOV #8,R2 | ADD R1,R2,R3 | XOR R1,R2,R4 | AND R1,R2,R6',
      'Prog 4: MOV #a,R0 | MOV #b,R1 | ADD R0,R1,R7 | AND R0,R1,R3 | XOR R0,R1,R2',
    ],
    circFiles: [
      {
        label: 'Download CPU.circ',
        href: '/circuits/CPU.circ',
        description: 'Complete 4-bit CPU with ALU, REGFILE, PC, ROM, IR & Control Unit',
      },
    ],
    interactiveKind: 'cpu',
    pinQuizIds: ['PIN-7483-1', 'PIN-74153-1'],
    truthTableId: 'PRELAB-EXP8-ALU',
    vivaFilter: ['CPU', '74xx'],
    defaultSheetRows: [
      { inputs: 'Prog 1: ADD R0(#5), R1(#4) → R3', expectedOutput: 'R3 = 0x9 (1001)', observedOutput: '' },
      { inputs: 'Prog 1: AND R3(#9), R2(#A) → R4', expectedOutput: 'R4 = 0x8 (1000)', observedOutput: '' },
      { inputs: 'Prog 3: XOR R1(#4), R2(#8) → R4', expectedOutput: 'R4 = 0xC (1100)', observedOutput: '' },
      { inputs: 'Prog 4: ADD R0(#A), R1(#B) → R7', expectedOutput: 'R7 = 0x5 (low 4b)', observedOutput: '' },
    ],
    notebookTemplate: {
      experimentNumber: 'Exp 08–10',
      experimentTitle: '4-Bit CPU Design: ALU, Register File, Control Unit & Assembly',
      icsUsed: 'Logisim CPU.circ (ALU, REGFILE R0–R7, PC, 16-bit ROM, IR)',
      aim: 'To design a 4-bit Harvard/Multiple-Bus CPU in Logisim (ALU, R0–R7 Register File, Memory/Control Unit) and execute Assembly Programs 1–4.',
      components: 'Logisim-evolution v3.7.2 (CPU.circ): PC Counter, 16-bit ROM, IR, Splitter, REGFILE, 4-bit ALU, Controlled Buffers, Hex Displays',
      circuitDetails:
        'Exp 8: REGFILE (8x 4-bit regs R0-R7, 3-bit Demux RD, dual 8:1 Mux RA/RB) + ALU (OP: 00=ADD, 01=AND, 10=OR, 11=XOR).\nExp 9: PC -> 16-bit ROM -> IR -> Splitter (RD, RB, RA, OP, NUM) + MOV/DATA tri-state bus control.\nExp 10: CPU.circ ROM = c012 c024 00a6 10a5 20a7 30a0.',
      truthTableNotes:
        'Prog 1: MOV #5,R0 | MOV #4,R1 | MOV #A,R2 | ADD R0,R1,R3(9) | AND R3,R2,R4(8)\nProg 2: MOV #3,R1 | MOV #2,R2 | ADD R1,R2,R4(5) | ADD R1,R2,R5(5) | OR R1,R2,R6(3)\nProg 3: MOV #4,R1 | MOV #8,R2 | ADD R1,R2,R3(C) | XOR R1,R2,R4(C) | AND R1,R2,R6(0)\nProg 4: MOV #A,R0 | MOV #B,R1 | ADD R0,R1,R7(5) | AND R0,R1,R3(A) | XOR R0,R1,R2(1)',
    },
  },
];

export interface CpuProgramStep {
  asm: string;
  machineHex?: string;
  op: 'MOV' | 'ADD' | 'AND' | 'OR' | 'XOR';
  rd: number;
  ra?: number;
  rb?: number;
  imm?: number;
}

export interface CpuProgramPreset {
  id: string;
  label: string;
  steps: CpuProgramStep[];
}

export const CPU_PROGRAMS: CpuProgramPreset[] = [
  {
    id: 'prog-1',
    label: 'Manual Program 1 (MOV/ADD/AND)',
    steps: [
      { asm: 'MOV #5, R0', op: 'MOV', rd: 0, imm: 0x5 },
      { asm: 'MOV #4, R1', op: 'MOV', rd: 1, imm: 0x4 },
      { asm: 'MOV #A, R2', op: 'MOV', rd: 2, imm: 0xa },
      { asm: 'ADD R0, R1, R3', op: 'ADD', ra: 0, rb: 1, rd: 3 },
      { asm: 'AND R3, R2, R4', op: 'AND', ra: 3, rb: 2, rd: 4 },
    ],
  },
  {
    id: 'prog-2',
    label: 'Manual Program 2 (MOV/ADD/OR)',
    steps: [
      { asm: 'MOV #3, R1', op: 'MOV', rd: 1, imm: 0x3 },
      { asm: 'MOV #2, R2', op: 'MOV', rd: 2, imm: 0x2 },
      { asm: 'ADD R1, R2, R4', op: 'ADD', ra: 1, rb: 2, rd: 4 },
      { asm: 'ADD R1, R2, R5', op: 'ADD', ra: 1, rb: 2, rd: 5 },
      { asm: 'OR R1, R2, R6', op: 'OR', ra: 1, rb: 2, rd: 6 },
    ],
  },
  {
    id: 'prog-3',
    label: 'Manual Program 3 (MOV/ADD/XOR/AND)',
    steps: [
      { asm: 'MOV #4, R1', op: 'MOV', rd: 1, imm: 0x4 },
      { asm: 'MOV #8, R2', op: 'MOV', rd: 2, imm: 0x8 },
      { asm: 'ADD R1, R2, R3', op: 'ADD', ra: 1, rb: 2, rd: 3 },
      { asm: 'XOR R1, R2, R4', op: 'XOR', ra: 1, rb: 2, rd: 4 },
      { asm: 'AND R1, R2, R6', op: 'AND', ra: 1, rb: 2, rd: 6 },
    ],
  },
  {
    id: 'prog-4',
    label: 'Manual Program 4 (MOV #A/#B)',
    steps: [
      { asm: 'MOV #A, R0', op: 'MOV', rd: 0, imm: 0xa },
      { asm: 'MOV #B, R1', op: 'MOV', rd: 1, imm: 0xb },
      { asm: 'ADD R0, R1, R7', op: 'ADD', ra: 0, rb: 1, rd: 7 },
      { asm: 'AND R0, R1, R3', op: 'AND', ra: 0, rb: 1, rd: 3 },
      { asm: 'XOR R0, R1, R2', op: 'XOR', ra: 0, rb: 1, rd: 2 },
    ],
  },
  {
    id: 'cpu-circ-rom',
    label: 'CPU.circ ROM (c012 c024 00a6...)',
    steps: [
      { asm: 'MOV #2, R1', machineHex: 'c012', op: 'MOV', rd: 1, imm: 0x2 },
      { asm: 'MOV #4, R2', machineHex: 'c024', op: 'MOV', rd: 2, imm: 0x4 },
      { asm: 'ADD R1, R2, R6', machineHex: '00a6', op: 'ADD', ra: 1, rb: 2, rd: 6 },
      { asm: 'AND R1, R2, R5', machineHex: '10a5', op: 'AND', ra: 1, rb: 2, rd: 5 },
      { asm: 'OR R1, R2, R7', machineHex: '20a7', op: 'OR', ra: 1, rb: 2, rd: 7 },
      { asm: 'XOR R1, R2, R0', machineHex: '30a0', op: 'XOR', ra: 1, rb: 2, rd: 0 },
    ],
  },
];
