/**
 * Domain: qm. Quine-McCluskey minimisation – the browser twin of packages/engines-py/qm.py.
 * Tabulation, prime implicant chart, essential PIs, don't-cares. Not trusted for grading.
 */
import type { StepTrace, TraceStep, Verdict } from './trace';

// ---------------------------------------------------------------------------
// Internal helpers
// ---------------------------------------------------------------------------

function popcount(n: number): number {
  let count = 0;
  let v = n;
  while (v) { count += v & 1; v >>>= 1; }
  return count;
}

function intToTerm(value: number, variables: number): string {
  return value.toString(2).padStart(variables, '0');
}

function termMinterms(term: string): number[] {
  const dashPositions: number[] = [];
  for (let i = 0; i < term.length; i++) {
    if (term[i] === '-') dashPositions.push(i);
  }
  let base = 0;
  const n = term.length;
  for (let i = 0; i < n; i++) {
    if (term[i] === '1') base |= (1 << (n - 1 - i));
  }
  const results: number[] = [];
  for (let mask = 0; mask < (1 << dashPositions.length); mask++) {
    let value = base;
    for (let bitIdx = 0; bitIdx < dashPositions.length; bitIdx++) {
      if (mask & (1 << bitIdx)) {
        value |= (1 << (n - 1 - dashPositions[bitIdx]));
      }
    }
    results.push(value);
  }
  return results.sort((a, b) => a - b);
}

function combineTwoTerms(termA: string, termB: string): string | null {
  if (termA.length !== termB.length) return null;
  const diffs: number[] = [];
  for (let i = 0; i < termA.length; i++) {
    if (termA[i] !== termB[i]) {
      if (termA[i] === '-' || termB[i] === '-') return null;
      diffs.push(i);
    }
  }
  if (diffs.length !== 1) return null;
  const result = termA.split('');
  result[diffs[0]] = '-';
  return result.join('');
}

function termToLiteral(term: string, variables: number): string {
  const varNames = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.slice(0, variables);
  const parts: string[] = [];
  for (let i = 0; i < term.length; i++) {
    if (term[i] === '1') parts.push(varNames[i]);
    else if (term[i] === '0') parts.push(varNames[i] + "'");
  }
  return parts.length ? parts.join('') : '1';
}

function expressionFromCover(cover: [string, number[]][], variables: number): string {
  if (!cover.length) return '0';
  const seen = new Set<string>();
  const unique: string[] = [];
  for (const [term] of cover) {
    const lit = termToLiteral(term, variables);
    if (!seen.has(lit)) { seen.add(lit); unique.push(lit); }
  }
  return unique.join(' + ');
}

function evalCover(cover: [string, number[]][], variables: number, value: number): number {
  for (const [term] of cover) {
    let match = true;
    for (let i = 0; i < term.length; i++) {
      const bit = (value >> (variables - 1 - i)) & 1;
      if (term[i] === '1' && bit !== 1) { match = false; break; }
      if (term[i] === '0' && bit !== 0) { match = false; break; }
    }
    if (match) return 1;
  }
  return 0;
}

// ---------------------------------------------------------------------------
// Validation
// ---------------------------------------------------------------------------

function validate(minterms: unknown, dontcares: unknown, variables: unknown): void {
  if (typeof variables !== 'number' || !Number.isInteger(variables) || variables < 2 || variables > 6) {
    throw new Error('variables must be an integer from 2 to 6');
  }
  const limit = 1 << variables;
  if (!Array.isArray(minterms) || minterms.length === 0) {
    throw new Error('minterms must be a non-empty array');
  }
  if (!Array.isArray(dontcares)) {
    throw new Error('dontcares must be an array');
  }
  for (const [name, lst] of [['minterms', minterms], ['dontcares', dontcares]] as const) {
    for (const v of lst) {
      if (typeof v !== 'number' || !Number.isInteger(v) || v < 0 || v >= limit) {
        throw new Error(`${name} values must be integers in 0..${limit - 1}`);
      }
    }
  }
  const mintermSet = new Set(minterms as number[]);
  const dontcareSet = new Set(dontcares as number[]);
  if (mintermSet.size !== minterms.length) throw new Error('minterms must not contain duplicates');
  if (dontcareSet.size !== dontcares.length) throw new Error('dontcares must not contain duplicates');
  for (const v of mintermSet) {
    if (dontcareSet.has(v)) throw new Error('minterms and dontcares must not overlap');
  }
}

// ---------------------------------------------------------------------------
// Core QM tabulation
// ---------------------------------------------------------------------------

interface CombineStep {
  term_a: string;
  term_b: string;
  result: string;
  group_a: number;
  group_b: number;
}

interface PrimeStep {
  term: string;
  minterms_covered: number[];
}

function tabulate(
  minterms: number[],
  dontcares: number[],
  variables: number,
): { primeImplicants: [string, number[]][]; combineSteps: CombineStep[]; primeSteps: PrimeStep[] } {
  const mintermSet = new Set(minterms);
  const allIndices = [...new Set([...minterms, ...dontcares])].sort((a, b) => a - b);

  // initial groups by popcount
  const initGroups = new Map<number, string[]>();
  for (const idx of allIndices) {
    const pc = popcount(idx);
    if (!initGroups.has(pc)) initGroups.set(pc, []);
    initGroups.get(pc)!.push(intToTerm(idx, variables));
  }
  // Sort terms within groups
  for (const [, terms] of initGroups) terms.sort();

  const combineSteps: CombineStep[] = [];
  const primeSteps: PrimeStep[] = [];
  const primeImplicants: [string, number[]][] = [];

  let generation = new Map<number, string[]>();
  for (const [pc, terms] of initGroups) {
    generation.set(pc, [...new Set(terms)]);
  }

  const allEverUsed = new Set<string>();

  while (true) {
    const usedThisRound = new Set<string>();
    const newGeneration = new Map<number, string[]>();
    const sortedPcs = [...generation.keys()].sort((a, b) => a - b);

    for (let i = 0; i < sortedPcs.length - 1; i++) {
      const pcA = sortedPcs[i];
      const pcB = sortedPcs[i + 1];
      const groupA = generation.get(pcA)!;
      const groupB = generation.get(pcB)!;
      for (const termA of groupA) {
        for (const termB of groupB) {
          const combined = combineTwoTerms(termA, termB);
          if (combined !== null) {
            usedThisRound.add(termA);
            usedThisRound.add(termB);
            if (!newGeneration.has(pcA)) newGeneration.set(pcA, []);
            const list = newGeneration.get(pcA)!;
            if (!list.includes(combined)) {
              list.push(combined);
              combineSteps.push({ term_a: termA, term_b: termB, result: combined, group_a: pcA, group_b: pcB });
            }
          }
        }
      }
    }

    // Terms not used this round are prime implicants
    for (const [, terms] of [...generation.entries()].sort((a, b) => a[0] - b[0])) {
      for (const term of terms) {
        if (!usedThisRound.has(term) && !allEverUsed.has(term)) {
          const covered = termMinterms(term).filter((m) => mintermSet.has(m));
          if (covered.length > 0) {
            primeImplicants.push([term, covered]);
            primeSteps.push({ term, minterms_covered: covered });
          }
        }
      }
    }

    allEverUsed.forEach((t) => usedThisRound.delete(t)); // not needed but keep logic clear
    for (const t of usedThisRound) allEverUsed.add(t);

    if (newGeneration.size === 0) break;
    generation = newGeneration;
  }

  // Deduplicate PIs
  const seenPiTerms = new Set<string>();
  const uniquePis: [string, number[]][] = [];
  const uniquePrimeSteps: PrimeStep[] = [];
  for (const [term, covered] of primeImplicants) {
    if (!seenPiTerms.has(term)) {
      seenPiTerms.add(term);
      uniquePis.push([term, covered]);
      uniquePrimeSteps.push({ term, minterms_covered: covered });
    }
  }

  return { primeImplicants: uniquePis, combineSteps, primeSteps: uniquePrimeSteps };
}

function findEssentialAndCover(
  primeImplicants: [string, number[]][],
  minterms: number[],
): { essentialPis: { term: string; minterms_covered: number[]; essential_minterm: number }[]; cover: [string, number[]][] } {
  const mintermSet = new Set(minterms);
  const chart = new Map<number, [string, number[]][]>();
  for (const m of minterms) chart.set(m, []);
  for (const [term, covered] of primeImplicants) {
    for (const m of covered) {
      if (chart.has(m)) chart.get(m)!.push([term, covered]);
    }
  }

  const essentialPis: { term: string; minterms_covered: number[]; essential_minterm: number }[] = [];
  const cover: [string, number[]][] = [];
  const coveredMinterms = new Set<number>();

  for (const m of [...minterms].sort((a, b) => a - b)) {
    const pisForM = chart.get(m)!;
    if (pisForM.length === 1) {
      const [term, cov] = pisForM[0];
      if (!cover.some(([t]) => t === term)) {
        cover.push([term, cov]);
        for (const c of cov) coveredMinterms.add(c);
        essentialPis.push({ term, minterms_covered: cov, essential_minterm: m });
      }
    }
  }

  // Greedy cover for remaining
  let remaining = new Set([...mintermSet].filter((m) => !coveredMinterms.has(m)));
  let remainingPis = primeImplicants.filter(([term]) => !cover.some(([t]) => t === term));

  while (remaining.size > 0) {
    let best: [string, number[]] | null = null;
    let bestCount = -1;
    for (const [term, cov] of [...remainingPis].sort((a, b) => a[0].localeCompare(b[0]))) {
      const count = cov.filter((m) => remaining.has(m)).length;
      if (count > bestCount) { bestCount = count; best = [term, cov]; }
    }
    if (best === null || bestCount === 0) break;
    cover.push(best);
    for (const c of best[1]) coveredMinterms.add(c);
    remaining = new Set([...remaining].filter((m) => !coveredMinterms.has(m)));
    remainingPis = remainingPis.filter(([t]) => t !== best![0]);
  }

  return { essentialPis, cover };
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

export function qmTrace(minterms: number[], dontcares: number[] = [], variables = 4): StepTrace {
  validate(minterms, dontcares, variables);

  const sortedMinterms = [...new Set(minterms)].sort((a, b) => a - b);
  const sortedDontcares = [...new Set(dontcares)].sort((a, b) => a - b);

  // Build initial groups
  const allIndices = [...new Set([...sortedMinterms, ...sortedDontcares])].sort((a, b) => a - b);
  const initGroups: Record<string, number[]> = {};
  for (const idx of allIndices) {
    const key = String(popcount(idx));
    if (!initGroups[key]) initGroups[key] = [];
    initGroups[key].push(idx);
  }

  const steps: TraceStep[] = [];
  function add(label: string, key: string, state: Record<string, unknown>, changed: string[], note?: string): void {
    const step: TraceStep = { index: steps.length, label, state: { ...state }, changed: [...changed], explanation_key: key };
    if (note) step.note = note;
    steps.push(step);
  }

  // Step 0: setup
  add(
    `Group ${sortedMinterms.length} minterm${sortedMinterms.length !== 1 ? 's' : ''} by number of 1-bits`,
    'qm.setup',
    { minterms: sortedMinterms, dontcares: sortedDontcares, variables, groups: initGroups },
    [],
  );

  const { primeImplicants, combineSteps, primeSteps } = tabulate(sortedMinterms, sortedDontcares, variables);

  for (const cs of combineSteps) {
    add(
      `Combine ${cs.term_a} and ${cs.term_b} \u2192 ${cs.result}`,
      'qm.combine',
      { term_a: cs.term_a, term_b: cs.term_b, result: cs.result, group_a: cs.group_a, group_b: cs.group_b },
      ['result'],
    );
  }

  for (const ps of primeSteps) {
    add(
      `${ps.term} cannot combine further: prime implicant covering [${ps.minterms_covered.join(', ')}]`,
      'qm.prime',
      { term: ps.term, minterms_covered: ps.minterms_covered },
      ['term'],
    );
  }

  add(
    'Build the prime implicant chart',
    'qm.chart',
    { prime_implicants: primeImplicants.map(([t, c]) => [t, c]), minterms: sortedMinterms },
    ['prime_implicants'],
  );

  const { essentialPis, cover } = findEssentialAndCover(primeImplicants, sortedMinterms);

  for (const es of essentialPis) {
    add(
      `${es.term} is essential: only PI covering minterm ${es.essential_minterm}`,
      'qm.essential',
      { term: es.term, minterms_covered: es.minterms_covered, essential_minterm: es.essential_minterm },
      ['term'],
    );
  }

  const coveredSet = new Set(cover.flatMap(([, c]) => c));
  const uncovered = sortedMinterms.filter((m) => !coveredSet.has(m));
  add(
    'Select minimum cover',
    'qm.cover',
    { cover: cover.map(([t, c]) => [t, c]), uncovered },
    ['cover'],
  );

  const expression = expressionFromCover(cover, variables);
  add(
    `Minimal SOP: ${expression}`,
    'qm.result',
    { expression, prime_implicants: primeImplicants.map(([t, c]) => [t, c]), cover: cover.map(([t, c]) => [t, c]) },
    ['expression'],
  );

  return { version: 1, domain: 'qm', steps };
}

export interface QmSpec {
  minterms: number[];
  dontcares?: number[];
  variables: number;
}

export interface QmAnswer {
  prime_implicants: ([string, number[]] | string)[];
  essential: string[];
  cover: ([string, number[]] | string)[];
}

function verdictResult(correct: boolean, partial: number, first: number | null, category: string | null): Verdict {
  return { correct, partial_credit: partial, first_wrong_position: first, error_category: correct ? null : category };
}

export function checkQm(spec: QmSpec, answer: unknown): Verdict {
  try {
    const minterms = spec.minterms.map(Number);
    const dontcares = (spec.dontcares ?? []).map(Number);
    const variables = Number(spec.variables);
    validate(minterms, dontcares, variables);
    if (typeof answer !== 'object' || answer === null || Array.isArray(answer)) {
      return verdictResult(false, 0, null, 'invalid_format');
    }
    const ans = answer as Record<string, unknown>;
    const rawPis = ans['prime_implicants'];
    const rawEssential = ans['essential'];
    const rawCover = ans['cover'];
    if (!Array.isArray(rawPis) || !Array.isArray(rawEssential) || !Array.isArray(rawCover)) {
      return verdictResult(false, 0, null, 'invalid_format');
    }

    const sortedMinterms = [...new Set(minterms)].sort((a, b) => a - b);
    const sortedDontcares = [...new Set(dontcares)].sort((a, b) => a - b);
    const trace = qmTrace(sortedMinterms, sortedDontcares, variables);
    const chartStep = trace.steps.find((s) => s.explanation_key === 'qm.chart')!;
    const expectedPiTerms = new Set((chartStep.state['prime_implicants'] as [string, number[]][]).map(([t]) => t));

    // Parse given PIs
    const givenPiTerms = new Set<string>();
    for (const item of rawPis) {
      if (typeof item === 'string') givenPiTerms.add(item);
      else if (Array.isArray(item) && typeof item[0] === 'string') givenPiTerms.add(item[0]);
      else return verdictResult(false, 0, null, 'invalid_format');
    }

    if (givenPiTerms.size !== expectedPiTerms.size || [...givenPiTerms].some((t) => !expectedPiTerms.has(t))) {
      return verdictResult(false, 0, null, 'wrong_prime_implicants');
    }

    const essentialSteps = trace.steps.filter((s) => s.explanation_key === 'qm.essential');
    const expectedEssentialTerms = new Set(essentialSteps.map((s) => s.state['term'] as string));
    const givenEssentialTerms = new Set(rawEssential.map(String));
    if (givenEssentialTerms.size !== expectedEssentialTerms.size ||
        [...givenEssentialTerms].some((t) => !expectedEssentialTerms.has(t))) {
      return verdictResult(false, 0, null, 'wrong_essential_pis');
    }

    // Check coverage
    const mintermSet = new Set(sortedMinterms);
    const covered = new Set<number>();
    for (const item of rawCover) {
      let term: string;
      if (typeof item === 'string') term = item;
      else if (Array.isArray(item) && typeof item[0] === 'string') term = item[0];
      else return verdictResult(false, 0, null, 'invalid_format');
      for (const m of termMinterms(term)) {
        if (mintermSet.has(m)) covered.add(m);
      }
    }
    if (covered.size < mintermSet.size) return verdictResult(false, 0, null, 'coverage_incomplete');

    const coverStep = trace.steps.find((s) => s.explanation_key === 'qm.cover')!;
    const expectedCoverSize = (coverStep.state['cover'] as unknown[]).length;
    if (rawCover.length > expectedCoverSize) return verdictResult(false, 0, null, 'not_minimal');

    return verdictResult(true, 1.0, null, null);
  } catch {
    return verdictResult(false, 0, null, 'invalid_format');
  }
}

// Export evalCover for testing
export { evalCover };
