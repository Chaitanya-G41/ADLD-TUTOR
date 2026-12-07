import { useState } from 'react';
import {
  combinationalTrace,
  type CombinationalCircuit,
  type CombinationalInputs,
} from '../../../../../packages/engines-ts/combinational';
import { RegisterRows, type RegisterRow } from '../shared/RegisterRows';
import { StateTable, type StateColumn } from '../shared/StateTable';
import { StepBar } from '../shared/StepBar';
import { useStepper } from '../shared/useStepper';
import { useTrace } from '../shared/useTrace';
import type { SimulatorMeta } from '../types';
import { explain } from './explain';

function parseMinterms(text: string): number[] | null {
  const trimmed = text.trim();
  if (trimmed === '') return [];
  const out: number[] = [];
  for (const p of trimmed.split(',')) {
    const t = p.trim();
    if (!/^\d+$/.test(t)) return null;
    out.push(Number(t));
  }
  return out;
}

const CIRCUITS: { id: CombinationalCircuit; label: string }[] = [
  { id: 'comparator_1', label: '1-bit comparator' },
  { id: 'comparator_4', label: '4-bit comparator' },
  { id: 'decoder_2_4', label: '2:4 decoder' },
  { id: 'decoder_3_8', label: '3:8 decoder' },
  { id: 'encoder_4_2', label: '4:2 priority encoder' },
  { id: 'encoder_8_3', label: '8:3 priority encoder' },
  { id: 'mux_function', label: '8:1 MUX function generator' },
];

function buildRows(circuit: CombinationalCircuit, st: Record<string, unknown>, changed: string[]): RegisterRow[] {
  const has = (k: string) => changed.includes(k);
  if (circuit.startsWith('comparator')) {
    return [
      { name: 'A', bits: String(st.A ?? ''), changed: has('A') },
      { name: 'B', bits: String(st.B ?? ''), changed: has('B') },
      { name: 'A > B', bits: String(st.gt ?? '0'), changed: has('gt') },
      { name: 'A = B', bits: String(st.eq ?? '0'), changed: has('eq') },
      { name: 'A < B', bits: String(st.lt ?? '0'), changed: has('lt') },
    ];
  }
  if (circuit.startsWith('decoder')) {
    return [
      { name: 'Addr', bits: String(st.address ?? ''), changed: has('address') },
      { name: 'Out', bits: String(st.outputs ?? ''), changed: has('outputs') },
    ];
  }
  return [
    { name: 'In', bits: String(st.inputs ?? ''), changed: has('inputs') },
    { name: 'Code', bits: String(st.code ?? ''), changed: has('code') },
    { name: 'Valid', bits: String(st.valid ?? '0'), changed: has('valid') },
  ];
}

function columnsFor(circuit: CombinationalCircuit): StateColumn[] {
  if (circuit.startsWith('comparator')) {
    return [{ key: 'A', label: 'A' }, { key: 'B', label: 'B' }, { key: 'gt', label: 'GT' }, { key: 'eq', label: 'EQ' }, { key: 'lt', label: 'LT' }];
  }
  if (circuit.startsWith('decoder')) {
    return [{ key: 'address', label: 'Address' }, { key: 'outputs', label: 'Outputs' }];
  }
  if (circuit.startsWith('encoder')) {
    return [{ key: 'inputs', label: 'Inputs' }, { key: 'code', label: 'Code' }, { key: 'valid', label: 'Valid' }];
  }
  return [{ key: 'data_inputs', label: 'Data inputs (I0..I7)' }];
}

function CombinationalSimulator() {
  const [circuit, setCircuit] = useState<CombinationalCircuit>('comparator_4');
  const [aText, setAText] = useState('1010');
  const [bText, setBText] = useState('0110');
  const [addrText, setAddrText] = useState('101');
  const [encText, setEncText] = useState('0101');
  const [minText, setMinText] = useState('0, 1, 3, 5, 6');

  function selectCircuit(next: CombinationalCircuit) {
    setCircuit(next);
    if (next === 'comparator_1') { setAText('1'); setBText('0'); }
    if (next === 'comparator_4') { setAText('1010'); setBText('0110'); }
    if (next === 'decoder_2_4') { setAddrText('10'); }
    if (next === 'decoder_3_8') { setAddrText('101'); }
    if (next === 'encoder_4_2') { setEncText('0101'); }
    if (next === 'encoder_8_3') { setEncText('00001000'); }
  }

  const { trace, error } = useTrace(() => {
    let inputs: CombinationalInputs;
    if (circuit.startsWith('comparator')) {
      inputs = { A: aText.trim(), B: bText.trim() };
    } else if (circuit.startsWith('decoder')) {
      inputs = { address: addrText.trim() };
    } else if (circuit.startsWith('encoder')) {
      inputs = { inputs: encText.trim() };
    } else {
      const mins = parseMinterms(minText);
      if (mins === null) throw new Error('Enter comma-separated minterms (0–15).');
      inputs = { minterms: mins, variables: 4 };
    }
    return combinationalTrace(circuit, inputs);
  }, [circuit, aText, bText, addrText, encText, minText]);

  const stepper = useStepper(trace?.steps.length ?? 0);
  const step = trace?.steps[stepper.step] ?? trace?.steps[0];
  const st = (step?.state ?? {}) as Record<string, unknown>;

  return (
    <>
      <h1>Combinational building blocks</h1>
      <p>Step through comparators, decoders, priority encoders, and multiplexer function generation.</p>

      <section>
        <div className="controls">
          <label>
            Circuit
            <select value={circuit} onChange={(e) => { selectCircuit(e.target.value as CombinationalCircuit); stepper.reset(); }}>
              {CIRCUITS.map((c) => (
                <option key={c.id} value={c.id}>{c.label}</option>
              ))}
            </select>
          </label>

          {circuit.startsWith('comparator') && (
            <>
              <label>A (binary)<input value={aText} onChange={(e) => { setAText(e.target.value); stepper.reset(); }} /></label>
              <label>B (binary)<input value={bText} onChange={(e) => { setBText(e.target.value); stepper.reset(); }} /></label>
            </>
          )}
          {circuit.startsWith('decoder') && (
            <label>Address (binary)<input value={addrText} onChange={(e) => { setAddrText(e.target.value); stepper.reset(); }} /></label>
          )}
          {circuit.startsWith('encoder') && (
            <label>Inputs (binary)<input value={encText} onChange={(e) => { setEncText(e.target.value); stepper.reset(); }} /></label>
          )}
          {circuit === 'mux_function' && (
            <label>Minterms (0–15)<input value={minText} onChange={(e) => { setMinText(e.target.value); stepper.reset(); }} /></label>
          )}
        </div>

        {error && <p className="sim-error" role="alert">{error}</p>}

        {trace && step && (
          <>
            {circuit !== 'mux_function' ? (
              <RegisterRows rows={buildRows(circuit, st, step.changed)} caption="Combinational signals" />
            ) : (
              <div className="sim-result">
                MUX inputs <code>I0..I7</code>: <code>{Array.isArray(st.data_inputs) ? st.data_inputs.join('  ') : ''}</code>
              </div>
            )}

            <div className="why" aria-live="polite">
              <strong>{step.label}</strong>
              <p>{explain[step.explanation_key] ?? ''}</p>
            </div>

            <StepBar stepper={stepper} label={step.label} />

            <StateTable
              caption="Combinational trace"
              steps={trace.steps}
              columns={columnsFor(circuit)}
              current={stepper.step}
              onSelect={stepper.setStep}
            />
          </>
        )}
      </section>
    </>
  );
}

export const simulator: SimulatorMeta = {
  id: 'combinational',
  title: 'Combinational blocks',
  unit: 2,
  summary: 'Comparators, decoders, priority encoders, and 8:1 MUX function generation.',
  experiments: [2, 3, 4],
  component: CombinationalSimulator,
};
