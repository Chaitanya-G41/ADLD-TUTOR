"""Guards the engine contract (docs/engine-contract.md) so new domains cannot drift from it.

For every packages/step-trace/<domain>-vectors.json there must be a Python test and a
TypeScript test that load the same file, plus a <domain>-parity.json of calls that the
parity test runs through both languages and compares exactly.
"""
import json
import re
import sys
import unittest
from pathlib import Path

from steptrace import DOMAIN_PATTERN, TRACE_VERSION

ROOT = Path(__file__).resolve().parents[2]
PY = ROOT / 'packages/engines-py'
TS = ROOT / 'packages/engines-ts'
VECTORS = ROOT / 'packages/step-trace'
LEGACY_FLAT_VECTORS = {'register'}  # written before the structured format existed
CASE_KEYS = {'name', 'input', 'expected', 'source'}


def domains():
    return sorted(p.name[: -len('-vectors.json')] for p in VECTORS.glob('*-vectors.json'))


class ContractTests(unittest.TestCase):
    def test_schema_matches_validator_version(self):
        schema = json.loads((VECTORS / 'schema.json').read_text())
        self.assertEqual(schema['properties']['version']['const'], TRACE_VERSION)
        self.assertEqual(set(schema['$defs']['step']['required']),
                         {'index', 'label', 'state', 'changed', 'explanation_key'})

    def test_every_vectors_file_has_both_tests(self):
        found = domains()
        self.assertTrue(found, 'expected at least the register vectors')
        for domain in found:
            with self.subTest(domain=domain):
                self.assertRegex(domain, DOMAIN_PATTERN.pattern)
                self.assertTrue((PY / f'{domain}.py').exists(), f'missing {domain}.py')
                self.assertTrue((PY / f'test_{domain}.py').exists(), f'missing test_{domain}.py')
                self.assertTrue((TS / f'{domain}.ts').exists(), f'missing {domain}.ts')
                self.assertTrue((TS / f'test-{domain}.mjs').exists(), f'missing test-{domain}.mjs')
                self.assertTrue((VECTORS / f'{domain}-parity.json').exists(),
                                f'missing {domain}-parity.json (Python and TypeScript must be compared on the same calls)')

    def test_vectors_declare_where_expected_values_came_from(self):
        for domain in domains():
            cases = json.loads((VECTORS / f'{domain}-vectors.json').read_text())
            self.assertIsInstance(cases, list)
            self.assertTrue(cases, f'{domain} vectors are empty')
            if domain in LEGACY_FLAT_VECTORS:
                continue
            for number, case in enumerate(cases):
                with self.subTest(domain=domain, case=number):
                    self.assertEqual(set(case), CASE_KEYS)
                    self.assertTrue(str(case['name']).strip())
                    self.assertTrue(str(case['source']).strip(),
                                    'source must name a textbook example, lab manual page or independent oracle')

    def test_domain_ids_do_not_shadow_the_standard_library(self):
        # A module called numbers.py or trace.py would replace the standard one and break other imports.
        for domain in domains():
            self.assertNotIn(domain, sys.stdlib_module_names, f'{domain} would shadow a standard-library module')
        for path in PY.glob('*.py'):
            if not path.name.startswith('test_'):
                self.assertNotIn(path.stem, sys.stdlib_module_names, f'{path.name} shadows a standard-library module')

    def test_ci_runner_exists(self):
        self.assertTrue((TS / 'run-tests.mjs').exists())


if __name__ == '__main__':
    unittest.main()
