// Expand one unsatisfied Petrick clause at a time. The input order breaks cost ties.
export function minimumCover(groups: Set<number>[], required: Set<number>, literals: number[]): number[] {
  const choices = new Map([...required].map(m => [m, groups.flatMap((g, i) => g.has(m) ? [i] : [])]));
  const memo = new Map<string, number[]>();
  const count = (indices: number[]) => indices.reduce((n, i) => n + literals[i], 0);
  function compare(a: number[], b: number[]) {
    const delta = a.length - b.length || count(a) - count(b);
    if (delta) return delta;
    for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] - b[i];
    return 0;
  }
  function solve(left: number[]): number[] {
    if (!left.length) return [];
    const key = left.join(',');
    const cached = memo.get(key);
    if (cached) return cached;
    const result = choices.get(left[0])!.map(i =>
      [i, ...solve(left.filter(m => !groups[i].has(m)))].sort((a, b) => a - b)
    ).sort(compare)[0];
    if (!result) throw new Error('Incomplete prime chart');
    memo.set(key, result);
    return result;
  }
  return solve([...required].sort((a,b) => choices.get(a)!.length - choices.get(b)!.length || a-b));
}
