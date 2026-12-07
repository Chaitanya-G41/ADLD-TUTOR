/**
 * Step-trace types and validation, the TypeScript twin of packages/engines-py/steptrace.py.
 * Contract: docs/engine-contract.md. Engine modules import the types with `import type`
 * so this file never needs to be resolved at run time.
 */
export interface TraceStep {
  index: number;
  label: string;
  state: Record<string, unknown>;
  changed: string[];
  explanation_key: string;
  note?: string;
}

export interface StepTrace {
  version: 1;
  domain?: string;
  steps: TraceStep[];
}

/** Result of checking a student's answer. Same keys as packages/engines-py/grading.py. */
export interface Verdict {
  correct: boolean;
  partial_credit: number;
  first_wrong_position: number | null;
  error_category: string | null;
}

export const TRACE_VERSION = 1;
const DOMAIN_PATTERN = /^[a-z][a-z0-9]*$/;
const EXPLANATION_KEY_PATTERN = /^[a-z0-9_]+(\.[a-z0-9_]+)+$/;
const STEP_KEYS = ['index', 'label', 'state', 'changed', 'explanation_key'];
const OPTIONAL_STEP_KEYS = ['note'];

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isPlainJson(value: unknown): boolean {
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return true;
  if (typeof value === 'number') return Number.isFinite(value);
  if (Array.isArray(value)) return value.every(isPlainJson);
  if (isObject(value)) return Object.values(value).every(isPlainJson);
  return false;
}

/** Throws an Error with a specific message unless `trace` satisfies the contract. */
export function assertTrace(trace: unknown): asserts trace is StepTrace {
  if (!isObject(trace)) throw new Error('Trace must be an object');
  const keys = Object.keys(trace);
  const allowed = ['version', 'steps', 'domain'];
  if (!keys.includes('version') || !keys.includes('steps') || keys.some((k) => !allowed.includes(k))) {
    throw new Error(`Trace keys must be version, steps and optional domain; got ${keys.join(', ')}`);
  }
  if (trace.version !== TRACE_VERSION) throw new Error(`Unsupported trace version ${String(trace.version)}`);
  if ('domain' in trace && !(typeof trace.domain === 'string' && DOMAIN_PATTERN.test(trace.domain))) {
    throw new Error('Trace domain must be lowercase letters and digits');
  }
  if (!Array.isArray(trace.steps) || trace.steps.length === 0) throw new Error('Trace needs at least one step');
  trace.steps.forEach((step: unknown, position: number) => assertStep(position, step));
}

function assertStep(position: number, step: unknown): void {
  const where = `Step ${position}`;
  if (!isObject(step)) throw new Error(`${where} must be an object`);
  const keys = Object.keys(step);
  if (STEP_KEYS.some((k) => !keys.includes(k)) || keys.some((k) => !STEP_KEYS.includes(k) && !OPTIONAL_STEP_KEYS.includes(k))) {
    throw new Error(`${where} has unexpected keys ${keys.join(', ')}`);
  }
  if (step.index !== position) {
    throw new Error(`${where} has index ${String(step.index)}; indexes must run 0, 1, 2 in order`);
  }
  if (typeof step.label !== 'string' || step.label.trim() === '') throw new Error(`${where} needs a non-empty label`);
  if (!isObject(step.state) || Object.keys(step.state).length === 0) {
    throw new Error(`${where} needs a non-empty state object`);
  }
  if (!isPlainJson(step.state)) throw new Error(`${where} state must be plain JSON (no NaN or custom objects)`);
  if (!Array.isArray(step.changed) || step.changed.some((name) => typeof name !== 'string')) {
    throw new Error(`${where} changed must be a list of state keys`);
  }
  const unknown = (step.changed as string[]).filter((name) => !(name in (step.state as object)));
  if (unknown.length) throw new Error(`${where} changed names ${unknown.join(', ')} that are not in state`);
  if (position === 0 && step.changed.length) throw new Error('Step 0 is the starting state and cannot list changes');
  if (typeof step.explanation_key !== 'string' || !EXPLANATION_KEY_PATTERN.test(step.explanation_key)) {
    throw new Error(`${where} explanation_key must look like domain.topic (lowercase, dot separated)`);
  }
  if ('note' in step && typeof step.note !== 'string') throw new Error(`${where} note must be text`);
}
