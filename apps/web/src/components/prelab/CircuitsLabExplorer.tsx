import { useState } from 'react';
import { CPU_PROGRAMS, type CircuitDownload } from '../../content/labManual';

type UsrMode = 'hold' | 'shift-right' | 'shift-left' | 'load';

function format4Bit(n: number): string {
  return (n & 0xf).toString(2).padStart(4, '0');
}

function RegistersSimPanel() {
  const [mode, setMode] = useState<UsrMode>('load');
  const [parallelBits, setParallelBits] = useState<number[]>([1, 0, 0, 0]);
  const [serialIn, setSerialIn] = useState<number>(0);
  const [q, setQ] = useState<number[]>([1, 0, 0, 0]);
  const [feedbackMode, setFeedbackMode] = useState<'none' | 'ring' | 'johnson'>('none');
  const [clockCount, setClockCount] = useState<number>(0);

  function stepClock() {
    setClockCount((c) => c + 1);
    setQ((prev) => {
      if (feedbackMode === 'ring') {
        return [prev[3], prev[0], prev[1], prev[2]];
      }
      if (feedbackMode === 'johnson') {
        return [prev[3] ? 0 : 1, prev[0], prev[1], prev[2]];
      }
      if (mode === 'load') return [...parallelBits];
      if (mode === 'shift-right') return [serialIn, prev[0], prev[1], prev[2]];
      if (mode === 'shift-left') return [prev[1], prev[2], prev[3], serialIn];
      return prev;
    });
  }

  function applyPreset(kind: 'ring' | 'johnson' | 'siso') {
    setClockCount(0);
    if (kind === 'ring') {
      setFeedbackMode('ring');
      setQ([1, 0, 0, 0]);
    } else if (kind === 'johnson') {
      setFeedbackMode('johnson');
      setQ([0, 0, 0, 0]);
    } else {
      setFeedbackMode('none');
      setMode('shift-right');
      setSerialIn(1);
      setQ([0, 0, 0, 0]);
    }
  }

  return (
    <div className="bench" style={{ margin: '12px 0 0' }}>
      <p className="eyebrow" style={{ color: 'var(--bench-muted)' }}>
        INTERACTIVE LOGISIM BENCH · REGISTERS.CIRC &amp; LAB.CIRC (EXP 6B)
      </p>
      <div className="bits" aria-label="Shift register Q3 to Q0 LEDs">
        {q.map((bit, idx) => (
          <div key={idx} className={bit ? 'high' : undefined}>
            <small>Q{3 - idx}</small>
            <span>{bit}</span>
          </div>
        ))}
      </div>

      <div className="controls" style={{ gap: 10, marginTop: 12 }}>
        <label className="field">
          <span style={{ color: 'var(--bench-muted)' }}>USR Mode (M1 M0)</span>
          <select
            value={feedbackMode === 'none' ? mode : feedbackMode}
            onChange={(e) => {
              const val = e.target.value;
              if (val === 'ring' || val === 'johnson') {
                applyPreset(val);
              } else {
                setFeedbackMode('none');
                setMode(val as UsrMode);
              }
            }}
          >
            <option value="load">Parallel Load (PIPO)</option>
            <option value="shift-right">Shift Right (SISO / SIPO / PISO)</option>
            <option value="shift-left">Shift Left</option>
            <option value="hold">Hold State</option>
            <option value="ring">Ring Counter (Q0 → D3)</option>
            <option value="johnson">Johnson Counter (Q0′ → D3)</option>
          </select>
        </label>

        {feedbackMode === 'none' && (mode === 'shift-right' || mode === 'shift-left') && (
          <button
            type="button"
            className="secondary"
            onClick={() => setSerialIn((s) => (s ? 0 : 1))}
          >
            Serial Input = {serialIn}
          </button>
        )}

        {feedbackMode === 'none' && mode === 'load' && (
          <div className="controls" style={{ gap: 6 }}>
            {parallelBits.map((bit, idx) => (
              <button
                key={idx}
                type="button"
                className="secondary"
                onClick={() =>
                  setParallelBits((prev) => prev.map((v, i) => (i === idx ? (v ? 0 : 1) : v)))
                }
              >
                P{3 - idx}={bit}
              </button>
            ))}
          </div>
        )}

        <button type="button" onClick={stepClock}>
          Pulse Clock (#{clockCount})
        </button>
        <button type="button" className="secondary" onClick={() => applyPreset('ring')}>
          Ring Preset (1000)
        </button>
        <button type="button" className="secondary" onClick={() => applyPreset('johnson')}>
          Johnson Preset (0000)
        </button>
      </div>
    </div>
  );
}

const LOCKOUT_NEXT: Record<number, number> = {
  0: 1, // unused -> recovers to 1
  1: 4,
  2: 3, // unused -> recovers to 3
  3: 1,
  4: 6,
  5: 6, // unused -> recovers to 6
  6: 7,
  7: 3,
};

function CountersSimPanel() {
  const [counterKind, setCounterKind] = useState<'decade' | 'lockout'>('lockout');
  const [stateVal, setStateVal] = useState<number>(4);

  function step() {
    if (counterKind === 'decade') {
      setStateVal((s) => (s + 1) % 10);
    } else {
      setStateVal((s) => LOCKOUT_NEXT[s & 7] ?? 4);
    }
  }

  const bits = counterKind === 'decade' ? 4 : 3;
  const bin = stateVal.toString(2).padStart(bits, '0').split('');

  return (
    <div className="bench" style={{ margin: '12px 0 0' }}>
      <p className="eyebrow" style={{ color: 'var(--bench-muted)' }}>
        INTERACTIVE LOGISIM BENCH · LAB.CIRC SYNCHRONOUS COUNTERS (EXP 7)
      </p>
      <div className="bits" aria-label="Counter state LEDs">
        {bin.map((b, idx) => (
          <div key={idx} className={b === '1' ? 'high' : undefined}>
            <small>Q{bits - 1 - idx}</small>
            <span>{b}</span>
          </div>
        ))}
      </div>
      <div className="controls" style={{ marginTop: 10 }}>
        <label className="field">
          <span style={{ color: 'var(--bench-muted)' }}>Counter Design</span>
          <select
            value={counterKind}
            onChange={(e) => {
              const next = e.target.value as 'decade' | 'lockout';
              setCounterKind(next);
              setStateVal(next === 'decade' ? 0 : 4);
            }}
          >
            <option value="lockout">Seq 4 → 6 → 7 → 3 → 1 (Lockout-Safe)</option>
            <option value="decade">Mod-10 Decade Counter (0 → 9)</option>
          </select>
        </label>
        <button type="button" onClick={step}>
          Clock Pulse (Current: {stateVal})
        </button>
        {counterKind === 'lockout' && (
          <button type="button" className="secondary" onClick={() => setStateVal(5)}>
            Test Unused State 5 (Lockout check)
          </button>
        )}
      </div>
    </div>
  );
}

function CpuCircExplorer() {
  const [progId, setProgId] = useState<string>(CPU_PROGRAMS[0].id);
  const [pc, setPc] = useState<number>(0);
  const [regs, setRegs] = useState<number[]>([0, 0, 0, 0, 0, 0, 0, 0]);
  const [lastTrace, setLastTrace] = useState<string>('Ready to fetch PC = 0');

  const program = CPU_PROGRAMS.find((p) => p.id === progId) ?? CPU_PROGRAMS[0];

  function reset(nextProgId = progId) {
    setProgId(nextProgId);
    setPc(0);
    setRegs([0, 0, 0, 0, 0, 0, 0, 0]);
    setLastTrace('Reset PC = 0, R0..R7 = 0x0');
  }

  function stepCpu() {
    if (pc >= program.steps.length) {
      setLastTrace('Program finished (Halt). Click Reset to re-run.');
      return;
    }
    const inst = program.steps[pc];
    setRegs((prev) => {
      const next = [...prev];
      let resVal = 0;
      if (inst.op === 'MOV') {
        resVal = (inst.imm ?? 0) & 0xf;
      } else {
        const a = prev[inst.ra ?? 0] & 0xf;
        const b = prev[inst.rb ?? 0] & 0xf;
        if (inst.op === 'ADD') resVal = (a + b) & 0xf;
        else if (inst.op === 'AND') resVal = a & b;
        else if (inst.op === 'OR') resVal = a | b;
        else if (inst.op === 'XOR') resVal = a ^ b;
      }
      next[inst.rd] = resVal;
      setLastTrace(
        `PC=${pc}: ${inst.asm}${inst.machineHex ? ` [${inst.machineHex}]` : ''} → R${inst.rd} = 0x${resVal.toString(16).toUpperCase()} (${format4Bit(resVal)})`,
      );
      return next;
    });
    setPc((p) => p + 1);
  }

  return (
    <div className="bench" style={{ margin: '12px 0 0' }}>
      <p className="eyebrow" style={{ color: 'var(--bench-muted)', marginBottom: 8 }}>
        CPU.CIRC SUBCIRCUIT MAP &amp; STEP-BY-STEP EXECUTOR (EXP 8, 9 &amp; 10)
      </p>
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))',
          gap: 10,
          marginBottom: 14,
        }}
      >
        <div
          style={{
            border: '1px solid var(--bench-border)',
            borderRadius: 8,
            padding: '10px 12px',
            background: 'rgba(255,255,255,0.05)',
          }}
        >
          <strong>Exp 8 · REGFILE</strong>
          <p style={{ margin: '4px 0 0', fontSize: 12 }}>
            8 × 4-bit registers R0–R7, Demux write (RD), dual 8:1 read ports (RA → A, RB → B)
          </p>
        </div>
        <div
          style={{
            border: '1px solid var(--bench-border)',
            borderRadius: 8,
            padding: '10px 12px',
            background: 'rgba(255,255,255,0.05)',
          }}
        >
          <strong>Exp 8 · 4-Bit ALU</strong>
          <p style={{ margin: '4px 0 0', fontSize: 12 }}>
            OP 00=ADD (Cin=0), 01=AND, 10=OR, 11=XOR selected via 4:1 Mux → Bus C
          </p>
        </div>
        <div
          style={{
            border: '1px solid var(--bench-border)',
            borderRadius: 8,
            padding: '10px 12px',
            background: 'rgba(255,255,255,0.05)',
          }}
        >
          <strong>Exp 9 · Control &amp; ROM</strong>
          <p style={{ margin: '4px 0 0', fontSize: 12 }}>
            8b PC Counter → 16b ROM → IR Splitter (RD, RB, RA, OP, NUM) &amp; MOV/DATA gates
          </p>
        </div>
      </div>

      <div className="controls" style={{ marginBottom: 12 }}>
        <label className="field" style={{ flex: 1, minWidth: 220 }}>
          <span style={{ color: 'var(--bench-muted)' }}>Select Assembly / ROM Program</span>
          <select value={progId} onChange={(e) => reset(e.target.value)}>
            {CPU_PROGRAMS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </select>
        </label>
        <button type="button" onClick={stepCpu}>
          Step Clock ({pc}/{program.steps.length})
        </button>
        <button type="button" className="secondary" onClick={() => reset(progId)}>
          Reset CPU
        </button>
      </div>

      <p className="mono" style={{ color: 'var(--bench-high-text)', fontSize: 13, marginBottom: 10 }}>
        {lastTrace}
      </p>

      <div className="bits" aria-label="CPU Register File R0 to R7">
        {regs.map((val, idx) => (
          <div key={idx} className={val !== 0 ? 'high' : undefined} style={{ width: 84, padding: '8px 6px', fontSize: 18 }}>
            <small>R{idx}</small>
            <span>0x{val.toString(16).toUpperCase()}</span>
            <small style={{ marginTop: 4, marginBottom: 0 }}>{format4Bit(val)}</small>
          </div>
        ))}
      </div>
    </div>
  );
}

export function CircuitsLabExplorer({
  kind,
  circFiles,
}: {
  kind: 'none' | 'registers' | 'counters' | 'cpu';
  circFiles: CircuitDownload[];
}) {
  if (kind === 'none' && circFiles.length === 0) return null;

  return (
    <div style={{ marginTop: 12 }}>
      {kind === 'registers' && <RegistersSimPanel />}
      {kind === 'counters' && <CountersSimPanel />}
      {kind === 'cpu' && <CpuCircExplorer />}

      {circFiles.length > 0 && (
        <div className="topic-item" style={{ marginTop: 12 }}>
          <p className="eyebrow" style={{ marginBottom: 4 }}>
            LOGISIM-EVOLUTION CIRCUIT FILES (.CIRC)
          </p>
          <div className="controls">
            {circFiles.map((file) => (
              <a key={file.href} className="button secondary" href={file.href} download>
                {file.label}
              </a>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
