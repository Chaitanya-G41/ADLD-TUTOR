import { apiFetch, readApiError } from '../api/http';
import type {
  DataRecordEntry,
  PracticeQuestion,
  PreLabPinQuestion,
  PreLabVivaQuestion,
} from '../types/domain';
import { refreshNotifications } from './notifications';

let sessionDataRecords: DataRecordEntry[] = [];

export const PIN_QUIZ_BANK: PreLabPinQuestion[] = [
  {
    id: 'PIN-7400-1',
    icNumber: '7400',
    icName: 'Quad 2-Input NAND Gate',
    pinCount: 14,
    targetPin: 7,
    prompt: 'On a 14-pin DIP 7400 IC, what is the function of Pin 7 and Pin 14?',
    choices: [
      'Pin 7 = GND, Pin 14 = Vcc (+5V)',
      'Pin 7 = Vcc (+5V), Pin 14 = GND',
      'Pin 7 = Gate 2 Output, Pin 14 = Gate 4 Output',
      'Pin 7 = Clock, Pin 14 = Clear',
    ],
    expectedChoice: 'Pin 7 = GND, Pin 14 = Vcc (+5V)',
    explanation:
      'Standard 14-pin TTL logic gates (7400, 7402, 7404, 7408, 7432, 7486) place GND at Pin 7 and Vcc (+5V) at Pin 14.',
    pinLabels: {
      1: '1A', 2: '1B', 3: '1Y', 4: '2A', 5: '2B', 6: '2Y', 7: 'GND',
      8: '3Y', 9: '3A', 10: '3B', 11: '4Y', 12: '4A', 13: '4B', 14: 'Vcc',
    },
  },
  {
    id: 'PIN-7483-1',
    icNumber: '7483',
    icName: '4-Bit Binary Full Adder',
    pinCount: 16,
    targetPin: 5,
    prompt: 'Unlike corner-powered 16-pin ICs, where are Vcc and GND located on the 7483?',
    choices: [
      'Pin 16 = Vcc, Pin 8 = GND',
      'Pin 5 = Vcc (+5V), Pin 12 = GND',
      'Pin 4 = Vcc (+5V), Pin 13 = GND',
      'Pin 1 = Vcc (+5V), Pin 16 = GND',
    ],
    expectedChoice: 'Pin 5 = Vcc (+5V), Pin 12 = GND',
    explanation:
      'The 7483 uses non-corner power pins: Pin 5 is Vcc and Pin 12 is GND. Wiring Pin 16 to Vcc damages or fails to power the chip (Pin 16 is B4, Pin 13 is C0, Pin 14 is C4).',
    pinLabels: {
      1: 'A4', 2: 'S3', 3: 'A3', 4: 'B3', 5: 'Vcc', 6: 'S2', 7: 'B2', 8: 'A2',
      9: 'S1', 10: 'A1', 11: 'B1', 12: 'GND', 13: 'C0', 14: 'C4', 15: 'S4', 16: 'B4',
    },
  },
  {
    id: 'PIN-7447-1',
    icNumber: '7447',
    icName: 'BCD-to-7-Segment Decoder/Driver',
    pinCount: 16,
    targetPin: 3,
    prompt: 'On the 7447 (16-pin DIP), what does Pin 3 (/LT) do when pulled LOW (0)?',
    choices: [
      'Blanks the entire display',
      'Lamp Test: lights all 7 segments (active-LOW)',
      'Selects common-cathode mode',
      'Latches the current BCD input',
    ],
    expectedChoice: 'Lamp Test: lights all 7 segments (active-LOW)',
    explanation:
      'Pin 3 (/LT = Lamp Test) is active-LOW: pulling it to 0 forces all segment outputs a–g LOW so every segment illuminates on a common-anode display (when /BI-RBO is HIGH).',
    pinLabels: {
      1: 'B', 2: 'C', 3: '/LT', 4: '/BI-RBO', 5: '/RBI', 6: 'D', 7: 'A', 8: 'GND',
      9: 'e', 10: 'd', 11: 'c', 12: 'b', 13: 'a', 14: 'g', 15: 'f', 16: 'Vcc',
    },
  },
  {
    id: 'PIN-7476-1',
    icNumber: '7476',
    icName: 'Dual J-K Flip-Flop with Preset & Clear',
    pinCount: 16,
    targetPin: 13,
    prompt: 'Where are Vcc and GND on the 16-pin DIP 7476 Dual J-K Flip-Flop?',
    choices: [
      'Pin 16 = Vcc, Pin 8 = GND',
      'Pin 5 = Vcc (+5V), Pin 13 = GND',
      'Pin 5 = Vcc (+5V), Pin 12 = GND',
      'Pin 4 = Vcc (+5V), Pin 12 = GND',
    ],
    expectedChoice: 'Pin 5 = Vcc (+5V), Pin 13 = GND',
    explanation:
      'Like the 7483, the 7476 has non-corner power pins: Pin 5 is Vcc and Pin 13 is GND. /PRE and /CLR are active-LOW asynchronous inputs.',
    pinLabels: {
      1: '1CLK', 2: '1/PRE', 3: '1/CLR', 4: '1J', 5: 'Vcc', 6: '2CLK', 7: '2/PRE', 8: '2/CLR',
      9: '2J', 10: '2/Q', 11: '2Q', 12: '2K', 13: 'GND', 14: '1/Q', 15: '1Q', 16: '1K',
    },
  },
  {
    id: 'PIN-74153-1',
    icNumber: '74153',
    icName: 'Dual 4-to-1 Multiplexer',
    pinCount: 16,
    targetPin: 8,
    prompt: 'Where are Vcc and GND on the 16-pin DIP 74153 Dual 4-to-1 MUX?',
    choices: [
      'Pin 16 = Vcc, Pin 8 = GND',
      'Pin 14 = Vcc, Pin 8 = GND',
      'Pin 1 = Vcc, Pin 16 = GND',
      'Pin 8 = Vcc, Pin 16 = GND',
    ],
    expectedChoice: 'Pin 16 = Vcc, Pin 8 = GND',
    explanation:
      'The 74153 is a corner-powered 16-pin DIP: Pin 16 is Vcc and Pin 8 is GND. Strobe inputs ~1G (pin 1) and ~2G (pin 15) are active-LOW.',
    pinLabels: {
      1: '~1G', 2: 'B', 3: '1C3', 4: '1C2', 5: '1C1', 6: '1C0', 7: '1Y', 8: 'GND',
      9: '2Y', 10: '2C0', 11: '2C1', 12: '2C2', 13: '2C3', 14: 'A', 15: '~2G', 16: 'Vcc',
    },
  },
  {
    id: 'PIN-74139-1',
    icNumber: '74139',
    icName: 'Dual 2-to-4 Decoder',
    pinCount: 16,
    targetPin: 8,
    prompt: 'Where are Vcc and GND on the 16-pin DIP 74139 Dual 2-to-4 Decoder?',
    choices: [
      'Pin 16 = Vcc, Pin 8 = GND',
      'Pin 1 = Vcc, Pin 16 = GND',
      'Pin 8 = Vcc, Pin 16 = GND',
      'Pin 14 = Vcc, Pin 8 = GND',
    ],
    expectedChoice: 'Pin 16 = Vcc, Pin 8 = GND',
    explanation:
      'The 74139 is a corner-powered 16-pin DIP: Pin 16 is Vcc and Pin 8 is GND. Enable inputs ~1G (pin 1) and ~2G (pin 15) are active-LOW.',
    pinLabels: {
      1: '~1G', 2: '1A', 3: '1B', 4: '~1Y0', 5: '~1Y1', 6: '~1Y2', 7: '~1Y3', 8: 'GND',
      9: '~2Y3', 10: '~2Y2', 11: '~2Y1', 12: '~2Y0', 13: '2B', 14: '2A', 15: '~2G', 16: 'Vcc',
    },
  },
  {
    id: 'PIN-74192-1',
    icNumber: '74192',
    icName: 'BCD Up/Down Counter',
    pinCount: 16,
    targetPin: 8,
    prompt: 'Where are Vcc and GND on the 16-pin DIP 74192 BCD Up/Down Counter?',
    choices: [
      'Pin 16 = Vcc, Pin 8 = GND',
      'Pin 5 = Vcc, Pin 12 = GND',
      'Pin 8 = Vcc, Pin 16 = GND',
      'Pin 1 = Vcc, Pin 8 = GND',
    ],
    expectedChoice: 'Pin 16 = Vcc, Pin 8 = GND',
    explanation:
      'The 74192 is a corner-powered 16-pin DIP: Pin 16 is Vcc and Pin 8 is GND. ~CU (pin 5) counts up, ~CD (pin 4) counts down (both active-LOW).',
    pinLabels: {
      1: 'B', 2: 'QB', 3: 'QA', 4: '~CD', 5: '~CU', 6: 'QD', 7: 'QC', 8: 'GND',
      9: 'D', 10: 'C', 11: '~LOAD', 12: '~BORROW', 13: '~CARRY', 14: 'CLR', 15: 'A', 16: 'Vcc',
    },
  },
];

export const PRELAB_TRUTH_TABLES: PracticeQuestion[] = [
  {
    id: 'PRELAB-7400-NAND',
    topic: 'U2-COMBINATIONAL',
    stem: 'Pre-lab check (IC 7400): Fill the 2-input NAND gate output column Y = ~(A·B).',
    kind: 'trace',
    expected: ['1', '1', '1', '0'],
    difficulty: 1,
    co: 'CO2',
    uiFormat: 'truth_table',
    truthTable: {
      inputs: ['A', 'B'],
      outputLabel: 'Y (7400)',
      rows: [
        ['0', '0'],
        ['0', '1'],
        ['1', '0'],
        ['1', '1'],
      ],
    },
    hints: [
      'NAND is the inversion of AND.',
      'Y = 0 only when both inputs A and B are 1.',
      'Rows (0,0), (0,1), (1,0) all output 1.',
      'Output vector: [1, 1, 1, 0].',
    ],
    status: 'published',
    ai_generated: false,
    version: 1,
  },
  {
    id: 'PRELAB-7447-SEGA',
    topic: 'U2-COMBINATIONAL',
    stem: 'Pre-lab check (IC 7447): Fill active-LOW segment a for BCD digits 0, 1, 2, 3 (0 = ON, 1 = OFF).',
    kind: 'trace',
    expected: ['0', '1', '0', '0'],
    difficulty: 2,
    co: 'CO2',
    uiFormat: 'truth_table',
    truthTable: {
      inputs: ['D', 'C', 'B', 'A'],
      outputLabel: 'a (active-LOW)',
      rows: [
        ['0', '0', '0', '0'],
        ['0', '0', '0', '1'],
        ['0', '0', '1', '0'],
        ['0', '0', '1', '1'],
      ],
    },
    hints: [
      'Segment a is the top horizontal bar.',
      '7447 outputs 0 to light a segment and 1 to keep it dark.',
      'Digit 1 has no top bar (a = 1); digits 0, 2, 3 light the top bar (a = 0).',
      'Active-LOW segment a for 0..3 is [0, 1, 0, 0].',
    ],
    status: 'published',
    ai_generated: false,
    version: 1,
    misconceptionId: '7447-active-low',
  },
  {
    id: 'PRELAB-74153-MUX',
    topic: 'U2-COMBINATIONAL',
    stem: 'Pre-lab check (IC 74153): Fill the 4-to-1 MUX output Y for select inputs A,B and data inputs C0-C3. Y = C[sel] where sel = 2·B + A.',
    kind: 'trace',
    expected: ['C0', 'C1', 'C2', 'C3'],
    difficulty: 2,
    co: 'CO2',
    uiFormat: 'truth_table',
    truthTable: {
      inputs: ['A', 'B'],
      outputLabel: 'Y = C[sel]',
      rows: [
        ['0', '0'],
        ['0', '1'],
        ['1', '0'],
        ['1', '1'],
      ],
    },
    hints: [
      'sel = 2·B + A, so sel = 0,1,2,3 for rows 0-3.',
      'Y = C0 when sel=0, C1 when sel=1, C2 when sel=2, C3 when sel=3.',
      'The ~1G strobe must be 0 (active) for the output to follow the selected data input.',
      'Expected output vector: [C0, C1, C2, C3].',
    ],
    status: 'published',
    ai_generated: false,
    version: 1,
  },
  {
    id: 'PRELAB-7476-FF',
    topic: 'U3-SEQUENTIAL',
    stem: 'Pre-lab check (IC 7476): Fill the J-K flip-flop next-state Q+ for J,K inputs (clock edge-triggered, /PRE=/CLR=1).',
    kind: 'trace',
    expected: ['0', '0', '1', 'toggle'],
    difficulty: 2,
    co: 'CO3',
    uiFormat: 'truth_table',
    truthTable: {
      inputs: ['J', 'K'],
      outputLabel: 'Q+',
      rows: [
        ['0', '0'],
        ['0', '1'],
        ['1', '0'],
        ['1', '1'],
      ],
    },
    hints: [
      'J=0,K=0: hold state (Q+ = Q).',
      'J=0,K=1: reset (Q+ = 0).',
      'J=1,K=0: set (Q+ = 1).',
      'J=1,K=1: toggle (Q+ = ~Q).',
    ],
    status: 'published',
    ai_generated: false,
    version: 1,
  },
  {
    id: 'PRELAB-74192-COUNT',
    topic: 'U3-SEQUENTIAL',
    stem: 'Pre-lab check (IC 74192): Fill the BCD count sequence for up-counting from 0. Q outputs show QD QC QB QA (MSB to LSB).',
    kind: 'trace',
    expected: ['0000', '0001', '0010', '0011'],
    difficulty: 1,
    co: 'CO3',
    uiFormat: 'truth_table',
    truthTable: {
      inputs: ['Clock'],
      outputLabel: 'QD QC QB QA',
      rows: [
        ['↑'],
        ['↑'],
        ['↑'],
        ['↑'],
      ],
    },
    hints: [
      '74192 is a synchronous BCD up/down counter.',
      '~CU goes LOW to count up: 0→1→2→3→...→9→0.',
      'Q outputs are QD (MSB) to QA (LSB), pins 6,7,2,3.',
      'First four BCD counts: 0000, 0001, 0010, 0011.',
    ],
    status: 'published',
    ai_generated: false,
    version: 1,
  },
];

export const VIVA_BANK: PreLabVivaQuestion[] = [
  {
    id: 'VIVA-TTL-1',
    experiment: 'General TTL Bench Setup',
    icNumber: '74xx',
    kind: 'mcq',
    prompt: 'What happens if an active-HIGH TTL input pin is left unconnected (floating) on the breadboard?',
    choices: [
      'It reliably reads as logic 0',
      'It reads as logic 1 and picks up noise',
      'It enters high-impedance tri-state output',
      'It short-circuits Vcc to GND',
    ],
    expectedAnswer: 'It reads as logic 1 and picks up noise',
    explanation:
      'Open TTL inputs float HIGH (logic 1) due to internal emitter bias, causing unexpected logic behavior—always tie unused inputs to GND or Vcc.',
  },
  {
    id: 'VIVA-7483-2',
    experiment: '4-Bit Adder / Subtractor',
    icNumber: '7483',
    kind: 'short',
    prompt: 'How do you perform A - B using an IC 7483 without an inverter IC on the carry path? State what B inputs and C0 receive.',
    expectedAnswer: 'XOR gates invert B and C0 = 1',
    explanation:
      'Feed each Bi through an XOR gate (7486) with a mode control bit M = 1 (producing ~B) and connect M = 1 to C0 so the 7483 computes A + ~B + 1.',
  },
  {
    id: 'VIVA-7447-3',
    experiment: 'BCD to 7-Segment Display',
    icNumber: '7447',
    kind: 'mcq',
    prompt: 'Which type of 7-segment LED display must be paired with an IC 7447?',
    choices: [
      'Common-cathode display (common pin to GND)',
      'Common-anode display (common pin to +5V via resistor)',
      'Either type with no wiring change',
      'AC-coupled LCD panel',
    ],
    expectedAnswer: 'Common-anode display (common pin to +5V via resistor)',
    explanation:
      'The 7447 has active-LOW open-collector outputs that sink current, so the display must have a common anode tied to +5V (with current-limiting resistors).',
  },
  {
    id: 'VIVA-7476-4',
    experiment: 'Flip-Flops & Counters',
    icNumber: '7476',
    kind: 'short',
    prompt: 'In an IC 7476, what voltage level activates /PRE and /CLR, and what happens if both are pulled LOW at the same time?',
    expectedAnswer: 'Active-LOW (0); both Q and /Q go HIGH (invalid state)',
    explanation:
      '/PRE and /CLR are active-LOW. Pulling both to 0 forces both Q and /Q to 1 simultaneously, which is an indeterminate/disallowed state.',
  },
];

export interface PrelabPassportSubmissionResult {
  ok: boolean;
  ready?: boolean;
  id?: string;
  experimentId?: number;
  error?: string;
}

export interface FacultyPrelabReadinessEntry {
  user_id: string;
  experiment_id: number;
  ready: boolean;
  submitted_at: string;
}

export function parseExperimentNumber(raw: string): number | null {
  const match = raw.match(/\d+/);
  if (!match) return null;
  const num = Number.parseInt(match[0], 10);
  return Number.isInteger(num) && num >= 1 && num <= 12 ? num : null;
}

export async function submitPrelabPassport(params: {
  experimentId: number;
  pinAnswers: Record<string, string>;
  truthTable: Array<Record<string, unknown>>;
  sketchRef?: string | null;
}): Promise<PrelabPassportSubmissionResult> {
  try {
    const response = await apiFetch(
      `/api/lab/prelab/${encodeURIComponent(String(params.experimentId))}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          pin_answers: params.pinAnswers,
          truth_table: params.truthTable,
          sketch_ref: params.sketchRef ?? null,
        }),
      },
    );
    const ct = response.headers.get('content-type') ?? '';
    if (!response.ok || !ct.includes('application/json')) {
      return {
        ok: false,
        error: await readApiError(
          response,
          `Pre-lab submission failed (HTTP ${response.status}).`,
        ),
      };
    }
    const data = (await response.json()) as {
      id: string;
      experiment_id: number;
      ready: boolean;
    };
    return {
      ok: true,
      id: data.id,
      experimentId: data.experiment_id,
      ready: data.ready,
    };
  } catch {
    return { ok: false, error: 'Could not reach /api/lab/prelab endpoint.' };
  }
}

export async function fetchPrelabPassport(experimentId: number): Promise<{
  found: boolean;
  ready?: boolean;
  pinAnswers?: Record<string, string>;
  truthTable?: Array<Record<string, unknown>>;
  sketchRef?: string | null;
}> {
  try {
    const response = await apiFetch(
      `/api/lab/prelab/${encodeURIComponent(String(experimentId))}`,
    );
    const ct = response.headers.get('content-type') ?? '';
    if (!response.ok || !ct.includes('application/json')) {
      return { found: false };
    }
    const data = (await response.json()) as {
      ready: boolean;
      pin_answers: Record<string, string>;
      truth_table: Array<Record<string, unknown>>;
      sketch_ref?: string | null;
    };
    return {
      found: true,
      ready: data.ready,
      pinAnswers: data.pin_answers,
      truthTable: data.truth_table,
      sketchRef: data.sketch_ref ?? null,
    };
  } catch {
    return { found: false };
  }
}

export async function fetchFacultyPrelabReadiness(
  experimentId: number,
): Promise<{ ok: boolean; students: FacultyPrelabReadinessEntry[]; error?: string }> {
  try {
    const response = await apiFetch(
      `/api/faculty/lab/prelab/${encodeURIComponent(String(experimentId))}`,
    );
    const ct = response.headers.get('content-type') ?? '';
    if (!response.ok || !ct.includes('application/json')) {
      return {
        ok: false,
        students: [],
        error: await readApiError(response, 'Could not load readiness list.'),
      };
    }
    const data = (await response.json()) as {
      students?: FacultyPrelabReadinessEntry[];
    };
    return { ok: true, students: data.students ?? [] };
  } catch {
    return { ok: false, students: [], error: 'Backend unreachable.' };
  }
}

export async function fetchDataRecords(): Promise<DataRecordEntry[]> {
  return sessionDataRecords;
}

export async function saveDataRecord(
  entry: DataRecordEntry,
): Promise<{ records: DataRecordEntry[]; syncedToBackend: boolean; error?: string }> {
  const expId = parseExperimentNumber(entry.experimentNumber) ?? 1;
  const res = await submitPrelabPassport({
    experimentId: expId,
    pinAnswers: { ic_used: entry.icUsed || '74xx' },
    truthTable: entry.rows.map((r) => ({ ...r })),
    sketchRef: entry.observations || entry.experimentTitle || null,
  });
  if (!res.ok) {
    return {
      records: sessionDataRecords,
      syncedToBackend: false,
      error: res.error ?? 'Failed to sync Pre-Lab data sheet to backend (/api/lab/prelab).',
    };
  }

  const exists = sessionDataRecords.some((item) => item.id === entry.id);
  sessionDataRecords = exists
    ? sessionDataRecords.map((item) => (item.id === entry.id ? entry : item))
    : [entry, ...sessionDataRecords];

  if (entry.status === 'saved') {
    refreshNotifications();
  }
  return { records: sessionDataRecords, syncedToBackend: true };
}
