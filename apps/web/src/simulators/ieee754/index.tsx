import { useState } from 'react';
import { ieee754DecodeTrace, ieee754EncodeTrace } from '../../../../../packages/engines-ts/ieee754';
import { RegisterRows } from '../shared/RegisterRows';
import { StateTable } from '../shared/StateTable';
import { StepBar } from '../shared/StepBar';
import { useTrace } from '../shared/useTrace';
import { useStepper } from '../shared/useStepper';
import type { SimulatorMeta } from '../types';
import { explain } from './explain';

const PRESETS = [
  { label: '1.0', hex: '3F800000' },
  { label: '\u2212118.625', hex: 'C2ED4000' },
  { label: 'Nearest to 0.1', hex: '3DCCCCCD' },
  { label: 'Smallest subnormal', hex: '00000001' },
  { label: 'Infinity', hex: '7F800000' },
  { label: 'NaN', hex: '7FC00000' },
];

const toBits = (hex: string) => parseInt(hex, 16).toString(2).padStart(32, '0');
const toHex = (bits: string) => parseInt(bits, 2).toString(16).toUpperCase().padStart(8, '0');

function Encode() {
  const [text, setText] = useState('-118.625');
  const { trace, error } = useTrace(() => {
    if (text.trim() === '') throw new Error('Type a number to encode, for example 0.1 or -118.625.');
    return ieee754EncodeTrace(text);
  }, [text]);
  const stepper = useStepper(trace?.steps.length ?? 1);
  if (!trace) return <p className="sim-error">{error}</p>;
  const step = trace.steps[stepper.step];
  const s = step.state as Record<string, string | number | null>;
  const changed = (key: string) => step.changed.includes(key);
  const rows = [
    { name: 'Sign', bits: s.sign === null ? '_' : String(s.sign), changed: changed('sign') },
    { name: 'Exp', bits: s.biased_exponent === null ? '_'.repeat(8) : Number(s.biased_exponent).toString(2).padStart(8, '0'), changed: changed('biased_exponent') },
    { name: 'Mant', bits: s.mantissa === null ? '_'.repeat(23) : String(s.mantissa), changed: changed('mantissa') },
  ];
  return (
    <>
      <label>
        Number to encode
        <input value={text} onChange={(e) => { setText(e.target.value); stepper.reset(); }} spellCheck={false} />
      </label>
      {error && <p className="sim-error" role="alert">{error}</p>}
      <p className="why"><strong>{step.label}</strong>{explain[step.explanation_key]}</p>
      <RegisterRows rows={rows} caption="The 32-bit word being built" />
      <dl className="facts">
        {s.exponent !== null && (<><dt>Exponent E</dt><dd>{String(s.exponent)}</dd></>)}
        {s.significand !== null && (<><dt>Significand</dt><dd>{String(s.significand)}</dd></>)}
        {s.rounding !== null && (<><dt>Rounding</dt><dd>{String(s.rounding).replace('_', ' ')}</dd></>)}
        {s.hex !== null && (<><dt>Hex</dt><dd>{String(s.hex)}</dd></>)}
      </dl>
      <StepBar stepper={stepper} label={step.label} />
      <StateTable
        steps={trace.steps}
        columns={[{ key: 'sign', label: 'Sign' }, { key: 'exponent', label: 'E' }, { key: 'significand', label: 'Significand' }, { key: 'biased_exponent', label: 'E + 127' }, { key: 'hex', label: 'Hex' }]}
        current={stepper.step}
        onSelect={stepper.setStep}
        caption="Every step"
      />
    </>
  );
}

function Decode() {
  const [word, setWord] = useState(toBits('C2ED4000'));
  const [hexText, setHexText] = useState('C2ED4000');
  const { trace } = useTrace(() => ieee754DecodeTrace(word), [word]);
  const stepper = useStepper(trace?.steps.length ?? 1);
  if (!trace) return null;
  const step = trace.steps[stepper.step];
  const s = step.state as Record<string, string | number | null>;
  const final = trace.steps[trace.steps.length - 1].state as Record<string, string>;

  const load = (bits: string) => {
    setWord(bits);
    setHexText(toHex(bits));
    stepper.reset();
  };
  const flip = (index: number) => load(word.slice(0, index) + (word[index] === '1' ? '0' : '1') + word.slice(index + 1));
  const groups = [
    { label: 'Sign', from: 0, to: 1 },
    { label: 'Exponent (8 bits)', from: 1, to: 9 },
    { label: 'Mantissa (23 bits)', from: 9, to: 32 },
  ];
  return (
    <>
      <div className="tabs" role="group" aria-label="Examples">
        {PRESETS.map((p) => (
          <button key={p.hex} type="button" aria-pressed={toHex(word) === p.hex} onClick={() => load(toBits(p.hex))}>{p.label}</button>
        ))}
      </div>
      <p>Press a bit to flip it, or type the word in hex.</p>
      <div className="bitedit">
        {groups.map((g) => (
          <div className="bitgroup" key={g.label}>
            <span className="bitgroup-label">{g.label}</span>
            <div className="bitgroup-bits">
              {word.slice(g.from, g.to).split('').map((bit, k) => (
                <button key={g.from + k} type="button" aria-pressed={bit === '1'} aria-label={`bit ${31 - (g.from + k)}, ${g.label.split(' ')[0].toLowerCase()}, is ${bit}`} onClick={() => flip(g.from + k)}>
                  {bit}
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
      <label>
        Hex
        <input
          value={hexText}
          maxLength={8}
          spellCheck={false}
          aria-invalid={!/^[0-9a-fA-F]{8}$/.test(hexText)}
          onChange={(e) => {
            setHexText(e.target.value.toUpperCase());
            if (/^[0-9a-fA-F]{8}$/.test(e.target.value)) { setWord(toBits(e.target.value)); stepper.reset(); }
          }}
        />
      </label>
      <p className="sim-result" role="status">Value: <code>{final.value}</code> ({final.category})</p>
      <p className="why"><strong>{step.label}</strong>{explain[step.explanation_key]}</p>
      <dl className="facts">
        {s.category !== null && (<><dt>Kind</dt><dd>{String(s.category)}</dd></>)}
        {s.exponent !== null && (<><dt>Exponent E</dt><dd>{String(s.exponent)}</dd></>)}
        {s.significand !== null && (<><dt>Significand</dt><dd>{String(s.significand)}</dd></>)}
      </dl>
      <StepBar stepper={stepper} label={step.label} />
      <StateTable
        steps={trace.steps}
        columns={[{ key: 'category', label: 'Kind' }, { key: 'exponent', label: 'E' }, { key: 'significand', label: 'Significand' }, { key: 'value', label: 'Value' }]}
        current={stepper.step}
        onSelect={stepper.setStep}
        caption="Every step"
      />
    </>
  );
}

function Ieee754Simulator() {
  const [mode, setMode] = useState<'encode' | 'decode'>('decode');
  return (
    <>
      <h1>IEEE 754 single precision</h1>
      <p>See how a number is stored in 32 bits: one sign bit, eight exponent bits and 23 mantissa bits.</p>
      <div className="tabs" role="group" aria-label="Direction">
        <button type="button" aria-pressed={mode === 'decode'} onClick={() => setMode('decode')}>Bits to number</button>
        <button type="button" aria-pressed={mode === 'encode'} onClick={() => setMode('encode')}>Number to bits</button>
      </div>
      <section>{mode === 'encode' ? <Encode /> : <Decode />}</section>
    </>
  );
}

export const simulator: SimulatorMeta = {
  id: 'ieee754',
  title: 'IEEE 754 floating point',
  unit: 1,
  summary: 'Flip the bits of a 32-bit float and watch its value change, or encode a number step by step.',
  component: Ieee754Simulator,
};
