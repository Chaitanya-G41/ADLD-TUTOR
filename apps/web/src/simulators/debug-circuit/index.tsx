import { useState } from 'react';
import type { SimulatorMeta } from '../types';
import { explain } from './explain';

const TRUTH_TABLE: { inputs: string; output: string }[] = [
  { inputs: '00', output: '0' },
  { inputs: '01', output: '1' },
  { inputs: '10', output: '1' },
  { inputs: '11', output: '0' },
];

// The "faulty" circuit: an XOR gate where the second input is stuck at 0
// So for input 01, output is 0 instead of 1 (the bug)
function computeFaultyOutput(a: number, b: number): number {
  // Stuck-at-0 fault on input B of the XOR
  const bEffective = 0;
  return a ^ bEffective;
}

function computeCorrectOutput(a: number, b: number): number {
  return a ^ b;
}

export function DebugCircuitSimulator() {
  const [inputA, setInputA] = useState(0);
  const [inputB, setInputB] = useState(0);
  const [testIndex, setTestIndex] = useState(0);

  const actualOutput = computeFaultyOutput(inputA, inputB);
  const expectedOutput = computeCorrectOutput(inputA, inputB);
  const isMatch = actualOutput === expectedOutput;

  const currentTest = TRUTH_TABLE[testIndex];

  return (
    <>
      <h1>Debug the Circuit</h1>
      <p>
        One component in this circuit is faulty. Toggle the inputs, observe
        the actual output versus the expected truth table, and identify which
        gate or connection needs correction.
      </p>

      <section className="card">
        <div className="controls" style={{ gap: 16 }}>
          <label className="field">
            Input A
            <select
              value={String(inputA)}
              onChange={(e) => setInputA(Number(e.target.value))}
            >
              <option value="0">0</option>
              <option value="1">1</option>
            </select>
          </label>
          <label className="field">
            Input B
            <select
              value={String(inputB)}
              onChange={(e) => setInputB(Number(e.target.value))}
            >
              <option value="0">0</option>
              <option value="1">1</option>
            </select>
          </label>
        </div>

        <div className="controls" style={{ marginTop: 12, gap: 16 }}>
          <label className="field">
            Actual output
            <select
              value={String(actualOutput)}
              disabled
            >
              <option value="0">0</option>
              <option value="1">1</option>
            </select>
          </label>
          <label className="field">
            Expected output
            <select value={String(expectedOutput)} disabled>
              <option value="0">0</option>
              <option value="1">1</option>
            </select>
          </label>
          <label className="field">
            Match
            <select value={String(Number(isMatch))} disabled>
              <option value="0">No</option>
              <option value="1">Yes</option>
            </select>
          </label>
        </div>

        {!isMatch && (
          <div className="notice warn" style={{ marginTop: 12 }}>
            <p>
              Mismatch detected for inputs A={inputA}, B={inputB}. The circuit
              produces <strong>{actualOutput}</strong> but the correct output
              is <strong>{expectedOutput}</strong>.
            </p>
          </div>
        )}

        <div className="controls" style={{ marginTop: 16, gap: 12 }}>
          <label className="field">
            Truth table step
            <select
              value={String(testIndex)}
              onChange={(e) => setTestIndex(Number(e.target.value))}
            >
              {TRUTH_TABLE.map((t, i) => (
                <option key={i} value={i}>
                  A={t.inputs[0]}, B={t.inputs[1]} → {t.output}
                </option>
              ))}
            </select>
          </label>
        </div>
      </section>

      <section className="card">
        <div className="why" aria-live="polite" style={{ marginTop: 0 }}>
          <strong>{explain['debug.observe']}</strong>
          <p>
            For A={currentTest.inputs[0]}, B={currentTest.inputs[1]}, the expected
            output is <strong>{currentTest.output}</strong>. The circuit under test
            produces <strong>{computeFaultyOutput(
              Number(currentTest.inputs[0]),
              Number(currentTest.inputs[1]),
            )}</strong>.
          </p>
          <p>
            <strong>{explain['debug.hypothesis']}</strong> One input to the XOR gate is
            stuck at a fixed logic level. Which input, and at what value?
          </p>
          <p>
            <strong>{explain['debug.fix']}</strong> The B input of the XOR is stuck at 0.
            Reconnect it to the actual input B signal.
          </p>
        </div>
      </section>

      {isMatch && (
        <div className="notice success" style={{ marginTop: 16 }}>
          <p>{explain['debug.verify']}</p>
        </div>
      )}
    </>
  );
}

export const simulator: SimulatorMeta = {
  id: 'debug-circuit',
  title: 'Debug the Circuit',
  unit: 2,
  summary:
    'Find the faulty gate or miswired connection by comparing actual outputs against the expected truth table.',
  experiments: [1, 2, 4],
  component: DebugCircuitSimulator,
};
