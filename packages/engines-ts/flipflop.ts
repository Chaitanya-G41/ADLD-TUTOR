/**
 * Domain: flipflop. SR, D, JK, T flip-flops; master-slave vs edge-triggered;
 * characteristic equations; timing diagram data; race-around / glitch demonstration.
 *
 * explanation_keys emitted:
 *   flipflop.start           initial state loaded
 *   flipflop.sr.set          SR flip-flop: S=1, R=0 → Q becomes 1
 *   flipflop.sr.reset        SR flip-flop: S=0, R=1 → Q becomes 0
 *   flipflop.sr.hold         SR flip-flop: S=0, R=0 → Q unchanged
 *   flipflop.sr.invalid      SR flip-flop: S=1, R=1 → forbidden / indeterminate state
 *   flipflop.d.capture       D flip-flop: Q captures D on the active edge
 *   flipflop.jk.set          JK flip-flop: J=1, K=0 → Q becomes 1
 *   flipflop.jk.reset        JK flip-flop: J=0, K=1 → Q becomes 0
 *   flipflop.jk.hold         JK flip-flop: J=0, K=0 → Q unchanged
 *   flipflop.jk.toggle       JK flip-flop: J=1, K=1 → Q toggles
 *   flipflop.t.hold          T flip-flop: T=0 → Q unchanged
 *   flipflop.t.toggle        T flip-flop: T=1 → Q toggles
 *   flipflop.masterslave     JK master-slave: slave captures master on falling edge, preventing race-around
 *
 * error_category values from checkFlipflop:
 *   wrong_state        Q at the requested cycle does not match
 *   complement_given   the complement Q_bar was given instead of Q
 *   invalid_format     answer cannot be parsed as 0 or 1
 */
import type { StepTrace, TraceStep, Verdict } from './trace';

const FF_TYPES = ['sr', 'd', 'jk', 't'] as const;
const TRIGGERS = ['posedge', 'negedge', 'highlevel', 'masterslave'] as const;

type FfType = (typeof FF_TYPES)[number];
type TriggerType = (typeof TRIGGERS)[number];

function qBar(q: string): string {
  return q === '0' ? '1' : '0';
}

function srNext(q: string, s: number, r: number): [string, string] {
  if (s === 1 && r === 1) return ['_', 'invalid'];
  if (s === 1) return ['1', 'set'];
  if (r === 1) return ['0', 'reset'];
  return [q, 'hold'];
}

function dNext(d: number): [string, string] {
  return [String(d), 'capture'];
}

function jkNext(q: string, j: number, k: number): [string, string] {
  if (j === 1 && k === 1) return [qBar(q), 'toggle'];
  if (j === 1) return ['1', 'set'];
  if (k === 1) return ['0', 'reset'];
  return [q, 'hold'];
}

function tNext(q: string, t: number): [string, string] {
  if (t === 1) return [qBar(q), 'toggle'];
  return [q, 'hold'];
}

function explanationKey(ffType: FfType, action: string, trigger: TriggerType): string {
  if (trigger === 'masterslave' && ffType === 'jk') return 'flipflop.masterslave';
  const mapping: Record<string, Record<string, string>> = {
    sr: {
      set: 'flipflop.sr.set',
      reset: 'flipflop.sr.reset',
      hold: 'flipflop.sr.hold',
      invalid: 'flipflop.sr.invalid',
    },
    d: { capture: 'flipflop.d.capture' },
    jk: {
      set: 'flipflop.jk.set',
      reset: 'flipflop.jk.reset',
      hold: 'flipflop.jk.hold',
      toggle: 'flipflop.jk.toggle',
    },
    t: {
      hold: 'flipflop.t.hold',
      toggle: 'flipflop.t.toggle',
    },
  };
  return mapping[ffType][action];
}

function validateInputs(ffType: string, inputs: Array<Record<string, number>>, trigger: string): void {
  if (!FF_TYPES.includes(ffType as FfType)) {
    throw new Error(`ff_type must be one of ${FF_TYPES.join(', ')}; got ${ffType}`);
  }
  if (!TRIGGERS.includes(trigger as TriggerType)) {
    throw new Error(`trigger must be one of ${TRIGGERS.join(', ')}; got ${trigger}`);
  }
  if (!Array.isArray(inputs) || inputs.length === 0) {
    throw new Error('inputs must be a non-empty array of objects');
  }
  const required: Record<string, string[]> = { sr: ['S', 'R'], d: ['D'], jk: ['J', 'K'], t: ['T'] };
  const req = required[ffType];
  for (let i = 0; i < inputs.length; i++) {
    const inp = inputs[i];
    if (typeof inp !== 'object' || inp === null || Array.isArray(inp)) {
      throw new Error(`inputs[${i}] must be an object`);
    }
    for (const k of req) {
      if (!(k in inp)) throw new Error(`inputs[${i}] is missing key ${k}`);
      if (inp[k] !== 0 && inp[k] !== 1) throw new Error(`inputs[${i}][${k}] must be 0 or 1; got ${inp[k]}`);
    }
  }
}

function triggerLabel(trigger: TriggerType): string {
  const labels: Record<TriggerType, string> = {
    posedge: 'positive edge',
    negedge: 'negative edge',
    highlevel: 'high level (latch)',
    masterslave: 'master-slave',
  };
  return labels[trigger];
}

export function flipflopTrace(
  ffType: string,
  inputs: Array<Record<string, number>>,
  trigger = 'posedge',
): StepTrace {
  validateInputs(ffType, inputs, trigger);
  const ff = ffType as FfType;
  const trig = trigger as TriggerType;

  let q = '0';
  const tLabel = triggerLabel(trig);

  const steps: TraceStep[] = [];

  // Step 0: initial state
  const initialState: Record<string, unknown> = {};
  if (ff === 'sr') {
    initialState['S'] = '0';
    initialState['R'] = '0';
  } else if (ff === 'd') {
    initialState['D'] = '0';
  } else if (ff === 'jk') {
    initialState['J'] = '0';
    initialState['K'] = '0';
  } else {
    initialState['T'] = '0';
  }
  initialState['Q'] = '0';
  initialState['Q_bar'] = '1';
  initialState['action'] = 'start';
  initialState['cycle'] = 0;

  steps.push({
    index: 0,
    label: `${ff.toUpperCase()} flip-flop (${tLabel}): initial state`,
    state: initialState,
    changed: [],
    explanation_key: 'flipflop.start',
  });

  for (let i = 0; i < inputs.length; i++) {
    const inp = inputs[i];
    const cycle = i + 1;
    const prevQ = q;
    const prevStep = steps[steps.length - 1];
    let qNext: string;
    let action: string;
    let note: string | undefined;

    if (ff === 'sr') {
      const s = inp['S'];
      const r = inp['R'];
      [qNext, action] = srNext(q, s, r);
    } else if (ff === 'd') {
      const d = inp['D'];
      [qNext, action] = dNext(d);
    } else if (ff === 'jk') {
      const j = inp['J'];
      const k = inp['K'];
      if (trig === 'masterslave' && j === 1 && k === 1) {
        [qNext, action] = jkNext(q, j, k);
        note =
          'Master-slave prevents race-around: master tracks while clock is high, ' +
          'slave captures on falling edge, so J=K=1 toggles exactly once.';
      } else {
        [qNext, action] = jkNext(q, j, k);
      }
    } else {
      const t = inp['T'];
      [qNext, action] = tNext(q, t);
    }

    q = qNext;
    const qBarVal = q !== '_' ? qBar(q) : '1';

    const state: Record<string, unknown> = {};
    if (ff === 'sr') {
      state['S'] = String(inp['S']);
      state['R'] = String(inp['R']);
    } else if (ff === 'd') {
      state['D'] = String(inp['D']);
    } else if (ff === 'jk') {
      state['J'] = String(inp['J']);
      state['K'] = String(inp['K']);
    } else {
      state['T'] = String(inp['T']);
    }
    state['Q'] = q;
    state['Q_bar'] = qBarVal;
    state['action'] = action;
    state['cycle'] = cycle;

    const changed: string[] = [];
    if (q !== prevQ) {
      changed.push('Q');
      changed.push('Q_bar');
    }
    if (action !== prevStep.state['action']) changed.push('action');
    changed.push('cycle');
    // Input signals
    if (ff === 'sr') {
      if (String(inp['S']) !== prevStep.state['S']) changed.push('S');
      if (String(inp['R']) !== prevStep.state['R']) changed.push('R');
    } else if (ff === 'd') {
      if (String(inp['D']) !== prevStep.state['D']) changed.push('D');
    } else if (ff === 'jk') {
      if (String(inp['J']) !== prevStep.state['J']) changed.push('J');
      if (String(inp['K']) !== prevStep.state['K']) changed.push('K');
    } else {
      if (String(inp['T']) !== prevStep.state['T']) changed.push('T');
    }

    // Build label
    const inputParts: string[] = [];
    if (ff === 'sr') inputParts.push(`S=${inp['S']}`, `R=${inp['R']}`);
    else if (ff === 'd') inputParts.push(`D=${inp['D']}`);
    else if (ff === 'jk') inputParts.push(`J=${inp['J']}`, `K=${inp['K']}`);
    else inputParts.push(`T=${inp['T']}`);

    const label = `Cycle ${cycle}: ${inputParts.join(', ')} \u2192 Q=${q} (${action})`;

    const step: TraceStep = {
      index: cycle,
      label,
      state,
      changed,
      explanation_key: explanationKey(ff, action, trig),
    };
    if (note !== undefined) step.note = note;
    steps.push(step);
  }

  const trace: StepTrace = { version: 1, domain: 'flipflop', steps };
  return trace;
}

function verdict(
  correct: boolean,
  partialCredit: number,
  firstWrongPosition: number | null,
  errorCategory: string | null,
): Verdict {
  return {
    correct,
    partial_credit: partialCredit,
    first_wrong_position: firstWrongPosition,
    error_category: correct ? null : errorCategory,
  };
}

function parseAnswer(answer: unknown): string | null {
  if (typeof answer === 'boolean') return null;
  if (typeof answer === 'number' && Number.isFinite(answer) && (answer === 0 || answer === 1)) {
    return String(Math.round(answer));
  }
  if (typeof answer === 'string' && (answer.trim() === '0' || answer.trim() === '1')) {
    return answer.trim();
  }
  return null;
}

export function checkFlipflop(spec: Record<string, unknown>, answer: unknown): Verdict {
  const given = parseAnswer(answer);
  if (given === null) return verdict(false, 0, null, 'invalid_format');

  let trace: StepTrace;
  try {
    trace = flipflopTrace(
      spec['ff_type'] as string,
      spec['inputs'] as Array<Record<string, number>>,
      (spec['trigger'] as string | undefined) ?? 'posedge',
    );
  } catch {
    return verdict(false, 0, null, 'invalid_format');
  }

  const cycleRaw = spec['cycle'] as number | undefined;
  const cycle = cycleRaw !== undefined ? cycleRaw : trace.steps.length - 1;
  if (typeof cycle !== 'number' || !Number.isInteger(cycle) || cycle < 0 || cycle >= trace.steps.length) {
    return verdict(false, 0, null, 'invalid_format');
  }

  const expectedQ = trace.steps[cycle].state['Q'] as string;
  if (expectedQ === '_') return verdict(false, 0, null, 'wrong_state');

  if (given === expectedQ) return verdict(true, 1.0, null, null);

  const expectedQBar = trace.steps[cycle].state['Q_bar'] as string;
  if (given === expectedQBar) return verdict(false, 0.0, null, 'complement_given');

  return verdict(false, 0.0, null, 'wrong_state');
}
