"""Independent oracle: enumerate all ternary cubes, then relax reachable truth masks."""
from itertools import product
import random
import unittest

from kmap import kmap_trace
from qm import qm_trace
from steptrace import validate_trace


def oracle(width, ones, dc):
    required = sum(1 << i for i in ones)
    permitted = required | sum(1 << i for i in dc)
    costs = {0: (0, 0)}
    for cube in product((0, 1, None), repeat=width):
        mask = sum(1 << i for i in range(1 << width)
                   if all(b is None or (i >> j) & 1 == b for j, b in enumerate(cube)))
        if mask & ~permitted or not mask & required:
            continue
        for old, (terms, literals) in tuple(costs.items()):
            new = old | (mask & required)
            candidate = terms + 1, literals + width - cube.count(None)
            if new not in costs or candidate < costs[new]:
                costs[new] = candidate
    return costs[required]


class MinimumTests(unittest.TestCase):
    def check_case(self, width, ones, dc):
        optimum = oracle(width, ones, dc)
        for engine in (kmap_trace, qm_trace):
            trace = engine(ones, dc, width)
            validate_trace(trace)
            cover = next(s['state']['cover'] for s in trace['steps']
                         if s['explanation_key'].endswith('.cover'))
            if engine is kmap_trace:
                literals = sum(width + 1 - len(group).bit_length() for group in cover)
                covered = {m for group in cover for m in group}
            else:
                literals = sum(width - term.count('-') for term, _ in cover)
                covered = {m for m in range(1 << width) for term, _ in cover
                           if all(a == '-' or a == b for a, b in zip(term, format(m, f'0{width}b')))}
            self.assertTrue(set(ones) <= covered <= set(ones + dc))
            self.assertEqual((len(cover), literals), optimum, (engine.__name__, ones, dc))

    def test_three_variables(self):
        for mask in range(1, 256):
            self.check_case(3, [i for i in range(8) if mask >> i & 1], [])

    def test_four_variables(self):
        rng = random.Random(234)
        for _ in range(128):
            values = [rng.randrange(3) for i in range(16)]
            self.check_case(4, [i for i, x in enumerate(values) if x == 1],
                            [i for i, x in enumerate(values) if x == 2])
