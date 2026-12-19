"""Exact prime cover by memoized expansion of the remaining Petrick clauses."""
from functools import lru_cache


def minimum_cover(groups, required, literals):
    choices = {m: [i for i, group in enumerate(groups) if m in group] for m in required}

    def cost(indices):
        return len(indices), sum(literals[i] for i in indices), indices

    @lru_cache(None)
    def solve(left):
        if not left:
            return ()
        cell = min(left, key=lambda m: (len(choices[m]), m))
        candidates = []
        for i in choices[cell]:
            rest = solve(left.difference(groups[i]))
            candidates.append(tuple(sorted((i, *rest))))
        return min(candidates, key=cost)

    return list(solve(frozenset(required)))
