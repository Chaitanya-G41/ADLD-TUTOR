"""Parity helper. Reads a JSON list of {domain, fn, args} calls on stdin and prints one JSON result per call.

packages/engines-ts/test-parity.mjs uses it to prove the Python and TypeScript engines return identical
output for the same input. A call that raises prints {"error": true}; an unknown function prints {"missing": true}.
"""
import importlib
import json
import re
import sys

DOMAIN = re.compile(r'^[a-z][a-z0-9]*$')
FUNCTION = re.compile(r'^([a-z][a-z0-9_]*_trace|check_[a-z0-9]+)$')


def main():
    results = []
    for call in json.load(sys.stdin):
        domain, name = call['domain'], call['fn']
        if not (DOMAIN.match(domain) and FUNCTION.match(name)):
            results.append({'missing': True})
            continue
        function = getattr(importlib.import_module(domain), name, None)
        if function is None:
            results.append({'missing': True})
            continue
        try:
            results.append({'ok': function(*call['args'])})
        except (ValueError, KeyError, TypeError):
            results.append({'error': True})
    sys.stdout.buffer.write(json.dumps(results, ensure_ascii=False).encode('utf-8'))


if __name__ == '__main__':
    main()
