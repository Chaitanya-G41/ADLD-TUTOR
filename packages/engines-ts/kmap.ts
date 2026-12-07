/**
 * Domain: kmap, the browser twin of packages/engines-py/kmap.py.
 * Karnaugh map minimisation for 2–4 variables with don't-cares, SOP and POS. Not trusted for grading.
 */
import type { StepTrace, TraceStep, Verdict } from './trace';

export type KmapForm = 'sop' | 'pos';

// ---------------------------------------------------------------------------
// K-map geometry
// ---------------------------------------------------------------------------

const GRAY2 = [0, 1, 3, 2];
const GRAY1 = [0, 1];
const VARNAMES = ['A', 'B', 'C', 'D'];

function layoutFor(variables: number): [number[], number[]] {
  if (variables === 2) return [GRAY1, GRAY1];
  if (variables === 3) return [GRAY2, GRAY1];
  return [GRAY2, GRAY2]; // 4
}

function gridShape(variables: number): [number, number] {
  const [rows, cols] = layoutFor(variables);
  return [rows.length, cols.length];
}

function mintermToRC(minterm: number, variables: number): [number, number] {
  const [rows, cols] = layoutFor(variables);
  const nColBits = variables <= 3 ? 1 : 2;
  const colVal = minterm & ((1 << nColBits) - 1);
  const rowVal = minterm >> nColBits;
  return [rows.indexOf(rowVal), cols.indexOf(colVal)];
}

function rcToMinterm(r: number, c: number, variables: number): number {
  const [rows, cols] = layoutFor(variables);
  const nColBits = variables <= 3 ? 1 : 2;
  return (rows[r] << nColBits) | cols[c];
}

function kmapString(minterms: Set<number>, dontcares: Set<number>, variables: number): string {
  const [nrows, ncols] = gridShape(variables);
  let s = '';
  for (let r = 0; r < nrows; r++) {
    for (let c = 0; c < ncols; c++) {
      const m = rcToMinterm(r, c, variables);
      s += minterms.has(m) ? '1' : dontcares.has(m) ? 'X' : '0';
    }
  }
  return s;
}

// ---------------------------------------------------------------------------
// Prime implicant enumeration
// ---------------------------------------------------------------------------

function isPowerOfTwo(n: number): boolean {
  return n > 0 && (n & (n - 1)) === 0;
}

function allGroups(minterms: Set<number>, dontcares: Set<number>, variables: number): Set<number>[] {
  const [nrows, ncols] = gridShape(variables);
  const allowed = new Set([...minterms, ...dontcares]);
  const groups: Set<number>[] = [];

  for (const h of [1, 2, 4]) {
    if (h > nrows) break;
    for (const w of [1, 2, 4]) {
      if (w > ncols) break;
      if (!isPowerOfTwo(h * w)) continue;
      for (let r0 = 0; r0 < nrows; r0++) {
        for (let c0 = 0; c0 < ncols; c0++) {
          const cells = new Set<number>();
          for (let dr = 0; dr < h; dr++) {
            for (let dc = 0; dc < w; dc++) {
              cells.add(rcToMinterm((r0 + dr) % nrows, (c0 + dc) % ncols, variables));
            }
          }
          if ([...cells].some((m) => !allowed.has(m))) continue;
          if (![...cells].some((m) => minterms.has(m))) continue;
          groups.push(cells);
        }
      }
    }
  }
  return groups;
}

function setsEqual(a: Set<number>, b: Set<number>): boolean {
  if (a.size !== b.size) return false;
  for (const v of a) if (!b.has(v)) return false;
  return true;
}

function isSubset(sub: Set<number>, sup: Set<number>): boolean {
  for (const v of sub) if (!sup.has(v)) return false;
  return true;
}

function primeImplicants(minterms: Set<number>, dontcares: Set<number>, variables: number): Set<number>[] {
  const all = allGroups(minterms, dontcares, variables);
  const pis: Set<number>[] = [];
  for (const g of all) {
    if (!all.some((other) => !setsEqual(g, other) && isSubset(g, other))) {
      if (!pis.some((existing) => setsEqual(existing, g))) {
        pis.push(g);
      }
    }
  }
  return pis;
}

// ---------------------------------------------------------------------------
// Minimum cover – Petrick's method
// ---------------------------------------------------------------------------

function petrick(pis: Set<number>[], targetSet: Set<number>): number[] {
  const minterms = [...targetSet].sort((a, b) => a - b);
  if (!minterms.length) return [];

  const coverage = new Map<number, number[]>();
  for (const m of minterms) {
    coverage.set(m, pis.map((pi, i) => (pi.has(m) ? i : -1)).filter((i) => i >= 0));
  }

  const essentialIdxs = new Set<number>();
  for (const m of minterms) {
    const covers = coverage.get(m)!;
    if (covers.length === 1) essentialIdxs.add(covers[0]);
  }

  const uncovered = new Set(minterms);
  for (const idx of essentialIdxs) {
    for (const m of pis[idx]) uncovered.delete(m);
  }

  if (!uncovered.size) return [...essentialIdxs].sort((a, b) => a - b);

  // Petrick: build product of sums
  let result: Set<number>[] = [];
  for (const m of [...uncovered].sort((a, b) => a - b)) {
    const clause = new Set(coverage.get(m)!);
    if (!result.length) {
      result = [clause];
      continue;
    }
    const newResult: Set<number>[] = [];
    for (const existing of result) {
      for (const lit of clause) {
        newResult.push(new Set([...existing, lit]));
      }
    }
    // Absorb supersets
    const absorbed = new Set<number>();
    for (let i = 0; i < newResult.length; i++) {
      for (let j = 0; j < newResult.length; j++) {
        if (i !== j && isSubset(newResult[j], newResult[i]) && !setsEqual(newResult[i], newResult[j])) {
          absorbed.add(i);
        }
      }
    }
    result = newResult.filter((_, i) => !absorbed.has(i));
  }

  let best: Set<number> | null = null;
  for (const option of result) {
    const combined = new Set([...essentialIdxs, ...option]);
    if (!best || combined.size < best.size ||
      (combined.size === best.size &&
        [...combined].reduce((s, i) => s + pis[i].size, 0) > [...best].reduce((s, i) => s + pis[i].size, 0))) {
      best = combined;
    }
  }
  return best ? [...best].sort((a, b) => a - b) : [...essentialIdxs].sort((a, b) => a - b);
}

// ---------------------------------------------------------------------------
// Expression synthesis
// ---------------------------------------------------------------------------

function groupToTermSop(group: Set<number>, variables: number): string {
  const list = [...group].sort((a, b) => a - b);
  if (list.length === 1) {
    const bits = list[0].toString(2).padStart(variables, '0');
    return VARNAMES.slice(0, variables).map((v, i) => v + (bits[i] === '1' ? '' : "'")).join('');
  }
  let xorMask = 0;
  for (const m of list) xorMask |= m ^ list[0];
  const ref = list[0];
  const parts: string[] = [];
  for (let i = 0; i < variables; i++) {
    const bitPos = variables - 1 - i;
    if (!((xorMask >> bitPos) & 1)) {
      parts.push(VARNAMES[i] + ((ref >> bitPos) & 1 ? '' : "'"));
    }
  }
  return parts.length ? parts.join('') : '1';
}

function groupToTermPos(group: Set<number>, variables: number): string {
  const list = [...group].sort((a, b) => a - b);
  if (list.length === 1) {
    const bits = list[0].toString(2).padStart(variables, '0');
    const inner = VARNAMES.slice(0, variables).map((v, i) => v + (bits[i] === '1' ? "'" : '')).join(' + ');
    return `(${inner})`;
  }
  let xorMask = 0;
  for (const m of list) xorMask |= m ^ list[0];
  const ref = list[0];
  const parts: string[] = [];
  for (let i = 0; i < variables; i++) {
    const bitPos = variables - 1 - i;
    if (!((xorMask >> bitPos) & 1)) {
      parts.push(VARNAMES[i] + ((ref >> bitPos) & 1 ? "'" : ''));
    }
  }
  const inner = parts.length ? parts.join(' + ') : '0';
  return `(${inner})`;
}

function buildExpressionSop(coverGroups: Set<number>[], variables: number): string {
  if (!coverGroups.length) return '0';
  const terms = coverGroups.map((g) => groupToTermSop(g, variables));
  terms.sort((a, b) => a.length - b.length || a.localeCompare(b));
  return terms.join(' + ');
}

function buildExpressionPos(coverGroups: Set<number>[], variables: number): string {
  if (!coverGroups.length) return '1';
  const terms = coverGroups.map((g) => groupToTermPos(g, variables));
  terms.sort((a, b) => a.length - b.length || a.localeCompare(b));
  return terms.join('');
}

// ---------------------------------------------------------------------------
// Validation
// ---------------------------------------------------------------------------

function validate(minterms: unknown, dontcares: unknown, variables: unknown, form: unknown): void {
  if (form !== 'sop' && form !== 'pos') throw new Error("form must be 'sop' or 'pos'");
  if (typeof variables !== 'number' || !Number.isInteger(variables) || variables < 2 || variables > 4) {
    throw new Error('variables must be 2, 3, or 4');
  }
  const total = 1 << (variables as number);
  if (!Array.isArray(minterms) || (minterms as unknown[]).some((m) => typeof m !== 'number' || !Number.isInteger(m))) {
    throw new Error('minterms must be a list of integers');
  }
  if (!Array.isArray(dontcares) || (dontcares as unknown[]).some((d) => typeof d !== 'number' || !Number.isInteger(d))) {
    throw new Error('dontcares must be a list of integers');
  }
  for (const [name, lst] of [['minterms', minterms as number[]], ['dontcares', dontcares as number[]]] as const) {
    for (const v of lst) {
      if (v < 0 || v >= total) throw new Error(`${name} entry ${v} is out of range for ${variables} variables (0–${total - 1})`);
    }
  }
  const mSet = new Set(minterms as number[]);
  for (const d of dontcares as number[]) {
    if (mSet.has(d)) throw new Error(`minterms and dontcares overlap at ${d}`);
  }
}

// ---------------------------------------------------------------------------
// Recorder (mirrors Python's _Steps)
// ---------------------------------------------------------------------------

class Recorder {
  state: Record<string, unknown>;
  steps: TraceStep[] = [];
  constructor(state: Record<string, unknown>) {
    this.state = state;
  }
  add(label: string, key: string, changed: string[], note?: string): void {
    const step: TraceStep = {
      index: this.steps.length,
      label,
      state: { ...this.state },
      changed: [...changed],
      explanation_key: key,
    };
    if (note) step.note = note;
    this.steps.push(step);
  }
}

// ---------------------------------------------------------------------------
// Main trace builder
// ---------------------------------------------------------------------------

export function kmapTrace(
  minterms: number[],
  dontcares: number[],
  variables: number,
  form: KmapForm = 'sop',
): StepTrace {
  validate(minterms, dontcares, variables, form);
  const mSet = new Set(minterms);
  const dSet = new Set(dontcares);

  const mapStr = kmapString(mSet, dSet, variables);
  const baseState: Record<string, unknown> = {
    minterms: [...mSet].sort((a, b) => a - b),
    dontcares: [...dSet].sort((a, b) => a - b),
    variables,
    form,
    map: mapStr,
    group: null,
    essential: false,
    cover: null,
    expression: null,
  };

  const s = new Recorder({ ...baseState });
  s.add(
    `Load ${variables}-variable K-map (${form.toUpperCase()}): minterms [${[...mSet].sort((a, b) => a - b).join(', ')}], don't-cares [${[...dSet].sort((a, b) => a - b).join(', ')}]`,
    'kmap.setup',
    [],
  );

  let pis: Set<number>[];
  let targetSet: Set<number>;
  let groupToTerm: (g: Set<number>, v: number) => string;
  let buildExpr: (groups: Set<number>[], v: number) => string;

  if (form === 'sop') {
    pis = primeImplicants(mSet, dSet, variables);
    targetSet = mSet;
    groupToTerm = groupToTermSop;
    buildExpr = buildExpressionSop;
  } else {
    const total = new Set(Array.from({ length: 1 << variables }, (_, i) => i));
    const zeros = new Set([...total].filter((m) => !mSet.has(m) && !dSet.has(m)));
    pis = primeImplicants(zeros, dSet, variables);
    targetSet = zeros;
    groupToTerm = groupToTermPos;
    buildExpr = buildExpressionPos;
  }

  // Sort: larger groups first, then by smallest minterm
  pis.sort((a, b) => {
    if (b.size !== a.size) return b.size - a.size;
    return Math.min(...a) - Math.min(...b);
  });

  // Group steps
  for (const pi of pis) {
    const sorted = [...pi].sort((a, b) => a - b);
    s.state = { ...baseState, group: sorted, essential: false, cover: null, expression: null };
    s.add(
      `Prime implicant: {${sorted.join(', ')}}, size ${pi.size}, term ${groupToTerm(pi, variables)}`,
      'kmap.group',
      ['group'],
    );
  }

  // Essential PI steps
  if (targetSet.size > 0) {
    const coverage = new Map<number, number[]>();
    for (const m of targetSet) {
      coverage.set(m, pis.map((pi, i) => (pi.has(m) ? i : -1)).filter((i) => i >= 0));
    }
    const essentialIdxs = new Set<number>();
    for (const m of targetSet) {
      const covers = coverage.get(m)!;
      if (covers.length === 1) essentialIdxs.add(covers[0]);
    }
    for (const idx of [...essentialIdxs].sort((a, b) => a - b)) {
      const pi = pis[idx];
      const sorted = [...pi].sort((a, b) => a - b);
      s.state = { ...baseState, group: sorted, essential: true, cover: null, expression: null };
      s.add(
        `Essential PI: {${sorted.join(', ')}}, term ${groupToTerm(pi, variables)}`,
        'kmap.essential',
        ['group', 'essential'],
      );
    }
  }

  // Cover step
  let coverGroups: Set<number>[];
  let coverList: number[][];
  if (!targetSet.size) {
    coverGroups = [];
    coverList = [];
  } else {
    const coverIdxs = petrick(pis, targetSet);
    coverGroups = coverIdxs.map((i) => pis[i]);
    coverList = coverGroups.map((g) => [...g].sort((a, b) => a - b));
  }

  s.state = { ...baseState, group: null, essential: false, cover: coverList, expression: null };
  s.add(`Cover selected: ${coverGroups.length} group(s)`, 'kmap.cover', ['cover']);

  // Result step
  const expression = buildExpr(coverGroups, variables);
  s.state = { ...s.state, expression };
  s.add(`Result: ${expression}`, 'kmap.result', ['expression']);

  return { version: 1, domain: 'kmap', steps: s.steps };
}

// ---------------------------------------------------------------------------
// Checker
// ---------------------------------------------------------------------------

function isValidRectangle(group: number[], variables: number): boolean {
  if (!group.length) return false;
  const [nrows, ncols] = gridShape(variables);
  const positions = group.map((m) => mintermToRC(m, variables));
  const rowsUsed = [...new Set(positions.map(([r]) => r))].sort((a, b) => a - b);
  const colsUsed = [...new Set(positions.map(([, c]) => c))].sort((a, b) => a - b);

  if (!isPowerOfTwo(rowsUsed.length) || !isPowerOfTwo(colsUsed.length)) return false;
  if (!isContiguousWrapped(rowsUsed, nrows)) return false;
  if (!isContiguousWrapped(colsUsed, ncols)) return false;

  const expected = new Set<number>();
  for (const r of expandWrapped(rowsUsed, nrows)) {
    for (const c of expandWrapped(colsUsed, ncols)) {
      expected.add(rcToMinterm(r, c, variables));
    }
  }
  const gSet = new Set(group);
  if (expected.size !== gSet.size) return false;
  for (const m of expected) if (!gSet.has(m)) return false;
  return true;
}

function isContiguousWrapped(indices: number[], size: number): boolean {
  const n = indices.length;
  if (n === 1 || n === size) return true;
  const s = [...indices].sort((a, b) => a - b);
  if (s[s.length - 1] - s[0] === n - 1) return true;
  for (let start = 0; start < n; start++) {
    let ok = true;
    for (let step = 0; step < n - 1; step++) {
      const curr = s[(start + step) % n];
      const nxt = s[(start + step + 1) % n];
      if (((nxt - curr) + size) % size !== 1) { ok = false; break; }
    }
    if (ok) return true;
  }
  return false;
}

function expandWrapped(indices: number[], size: number): number[] {
  const s = [...indices].sort((a, b) => a - b);
  const n = s.length;
  for (let startIdx = 0; startIdx < n; startIdx++) {
    const candidate = Array.from({ length: n }, (_, i) => (s[startIdx] + i) % size);
    if (new Set(candidate).size === n && candidate.every((v) => s.includes(v))) return candidate;
  }
  return s;
}

function verdictResult(correct: boolean, partial: number, first: number | null, category: string | null): Verdict {
  return { correct, partial_credit: partial, first_wrong_position: first, error_category: correct ? null : category };
}

export interface KmapSpec {
  minterms: number[];
  dontcares: number[];
  variables: number;
  form?: KmapForm;
  groups: number[][];
}

export function checkKmap(spec: KmapSpec, _answer: unknown): Verdict {
  try {
    const { minterms, dontcares, variables, groups } = spec;
    const form: KmapForm = spec.form ?? 'sop';
    validate(minterms, dontcares, variables, form);
    if (!Array.isArray(groups)) return verdictResult(false, 0, null, 'invalid_format');

    const mSet = new Set(minterms);
    const dSet = new Set(dontcares);
    const total = new Set(Array.from({ length: 1 << variables }, (_, i) => i));
    const zeros = new Set([...total].filter((m) => !mSet.has(m) && !dSet.has(m)));

    const forbiddenInGroup = form === 'sop' ? zeros : mSet;
    const requiredCells = form === 'sop' ? mSet : zeros;

    for (const grp of groups) {
      if (!Array.isArray(grp)) return verdictResult(false, 0, null, 'invalid_format');
      const grpSet = new Set(grp);
      if (!isPowerOfTwo(grpSet.size)) return verdictResult(false, 0, null, 'group_not_power_of_two');
      if (!isValidRectangle(grp, variables)) return verdictResult(false, 0, null, 'group_not_rectangle');
      for (const m of grpSet) {
        if (forbiddenInGroup.has(m)) return verdictResult(false, 0, null, 'group_contains_zero');
      }
      const hasRequired = form === 'sop'
        ? [...grpSet].some((m) => mSet.has(m))
        : [...grpSet].some((m) => zeros.has(m));
      if (!hasRequired) return verdictResult(false, 0, null, 'group_contains_dc_only');
    }

    const covered = new Set<number>();
    for (const grp of groups) {
      for (const m of grp) if (requiredCells.has(m)) covered.add(m);
    }
    for (const m of requiredCells) if (!covered.has(m)) return verdictResult(false, 0, null, 'coverage_incomplete');

    // Minimality
    const refPis = form === 'sop'
      ? primeImplicants(mSet, dSet, variables)
      : primeImplicants(zeros, dSet, variables);
    const refIdxs = petrick(refPis, requiredCells);
    if (groups.length > refIdxs.length) return verdictResult(false, 0, null, 'not_minimal');

    return verdictResult(true, 1.0, null, null);
  } catch {
    return verdictResult(false, 0, null, 'invalid_format');
  }
}
