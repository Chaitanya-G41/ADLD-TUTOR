"""Shared helper for the domain tests: runs a packages/step-trace/<domain>-vectors.json file.

A case is {name, input, expected, source}. expected may hold:
  final: {key: value}   these keys of the last step's state must match exactly
  track: {keys: [explanation keys], fields: [state keys], rows: [[values per field], ...]}
         for the steps whose explanation_key is in keys, in order, the listed fields must match rows
"""
import json
from pathlib import Path

from steptrace import validate_trace

VECTORS = Path(__file__).resolve().parents[1] / 'step-trace'


def load_vectors(domain):
    return json.loads((VECTORS / f'{domain}-vectors.json').read_text(encoding='utf-8'))


def run_vectors(test, domain, make_trace):
    """make_trace(input_dict) returns a step trace. Fails `test` on the first mismatch."""
    cases = load_vectors(domain)
    test.assertTrue(cases)
    for case in cases:
        with test.subTest(case=case['name']):
            trace = validate_trace(make_trace(case['input']))
            expected = case['expected']
            final = trace['steps'][-1]['state']
            for key, value in expected.get('final', {}).items():
                test.assertEqual(final[key], value, f'final {key}')
            track = expected.get('track')
            if track:
                rows = [[step['state'][f] for f in track['fields']]
                        for step in trace['steps'] if step['explanation_key'] in track['keys']]
                test.assertEqual(rows, track['rows'], 'tracked registers')
