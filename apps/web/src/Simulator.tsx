import { useEffect, useMemo, useState } from 'react';
import { registerTrace, RegisterMode } from '../../..//packages/engines-ts/register';

export function Simulator() {
  const [mode, setMode] = useState<RegisterMode>('ring');
  const [start, setStart] = useState('1000');
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(700);
  const states = useMemo(() => registerTrace(parseInt(start || '0', 2), mode, 16).steps, [start, mode]);
  useEffect(() => { if (!playing) return; const timer = setInterval(() => setStep((s) => s < 16 ? s + 1 : 0), speed); return () => clearInterval(timer); }, [playing, speed]);
  const current = states[step]?.state.Q ?? '0000';
  return <><p className="eyebrow">VIRTUAL BENCH / UNIT II</p><h1>Watch the bits move.</h1><p>Trainer-kit convention: Q0 feeds Q3 and the register shifts right.</p><section><div className="controls"><label>Register mode<select value={mode} onChange={e => { setMode(e.target.value as RegisterMode); setStart(e.target.value === 'johnson' ? '0000' : '1000'); setStep(0); }}>{['ring','johnson','left','right','hold'].map(m => <option key={m}>{m}</option>)}</select></label><label>Initial bits<input value={start} maxLength={4} onChange={e => { setStart(e.target.value.replace(/[^01]/g, '')); setStep(0); }} /></label><label>Clock interval<select value={speed} onChange={e => setSpeed(Number(e.target.value))}><option value={1200}>Slow</option><option value={700}>Normal</option><option value={250}>Fast</option></select></label></div><div className="bench"><p>CLOCK EDGE {step} · Q3 → Q0</p><div className="bits">{current.split('').map((bit, i) => <div key={i} className={bit === '1' ? 'high' : ''}><small>Q{3 - i}</small>{bit}</div>)}</div><p aria-live="polite">Register state: {current}</p></div><div className="controls"><button disabled={!step} onClick={() => setStep(step - 1)}>Previous</button><button onClick={() => setPlaying(!playing)}>{playing ? 'Pause' : 'Play'}</button><button disabled={step === 16} onClick={() => setStep(step + 1)}>Next edge</button><button onClick={() => { setPlaying(false); setStep(0); }}>Reset</button><input aria-label="Clock step" type="range" min="0" max="16" value={step} onChange={e => setStep(+e.target.value)} /></div></section><section><h2>Clock history</h2><div className="history">{states.slice(0, step + 1).map(s => <button key={s.index} onClick={() => setStep(s.index)}>{s.index}: {s.state.Q}</button>)}</div></section></>;
}
