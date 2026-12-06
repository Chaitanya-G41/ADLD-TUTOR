"""Step-trace validation shared by every engine domain.

A step trace is the one JSON shape that drives the stepper UI, timing
diagrams, tutor context and animation templates. The contract is written up in
docs/engine-contract.md and mirrored in packages/step-trace/schema.json.

The module is called ``steptrace`` (not ``trace``) so it never shadows the
standard-library ``trace`` module.
"""
import json
import re

TRACE_VERSION = 1
DOMAIN_PATTERN = re.compile(r'^[a-z][a-z0-9]*$')
EXPLANATION_KEY_PATTERN = re.compile(r'^[a-z0-9_]+(\.[a-z0-9_]+)+$')
STEP_KEYS = {'index', 'label', 'state', 'changed', 'explanation_key'}
OPTIONAL_STEP_KEYS = {'note'}
TRACE_KEYS = {'version', 'steps'}
OPTIONAL_TRACE_KEYS = {'domain'}


def validate_trace(trace):
    """Return ``trace`` unchanged if it satisfies the contract, else raise ValueError."""
    if not isinstance(trace, dict):
        raise ValueError('Trace must be an object')
    keys = set(trace)
    if not TRACE_KEYS <= keys or keys - TRACE_KEYS - OPTIONAL_TRACE_KEYS:
        raise ValueError(f'Trace keys must be version, steps and optional domain; got {sorted(keys)}')
    if trace['version'] != TRACE_VERSION or isinstance(trace['version'], bool):
        raise ValueError(f'Unsupported trace version {trace["version"]!r}')
    if 'domain' in trace and not (isinstance(trace['domain'], str) and DOMAIN_PATTERN.match(trace['domain'])):
        raise ValueError('Trace domain must be lowercase letters and digits')
    steps = trace['steps']
    if not isinstance(steps, list) or not steps:
        raise ValueError('Trace needs at least one step')
    for position, step in enumerate(steps):
        _validate_step(position, step)
    return trace


def _validate_step(position, step):
    where = f'Step {position}'
    if not isinstance(step, dict):
        raise ValueError(f'{where} must be an object')
    keys = set(step)
    if not STEP_KEYS <= keys or keys - STEP_KEYS - OPTIONAL_STEP_KEYS:
        raise ValueError(f'{where} has unexpected keys {sorted(keys)}')
    if step['index'] != position or isinstance(step['index'], bool):
        raise ValueError(f'{where} has index {step["index"]!r}; indexes must run 0, 1, 2 in order')
    if not isinstance(step['label'], str) or not step['label'].strip():
        raise ValueError(f'{where} needs a non-empty label')
    if not isinstance(step['state'], dict) or not step['state']:
        raise ValueError(f'{where} needs a non-empty state object')
    try:
        json.dumps(step['state'], allow_nan=False)
    except (TypeError, ValueError):
        raise ValueError(f'{where} state must be plain JSON (no NaN, sets or custom objects)')
    changed = step['changed']
    if not isinstance(changed, list) or any(not isinstance(name, str) for name in changed):
        raise ValueError(f'{where} changed must be a list of state keys')
    unknown = [name for name in changed if name not in step['state']]
    if unknown:
        raise ValueError(f'{where} changed names {unknown} that are not in state')
    if position == 0 and changed:
        raise ValueError('Step 0 is the starting state and cannot list changes')
    if not isinstance(step['explanation_key'], str) or not EXPLANATION_KEY_PATTERN.match(step['explanation_key']):
        raise ValueError(f'{where} explanation_key must look like domain.topic (lowercase, dot separated)')
    if 'note' in step and not isinstance(step['note'], str):
        raise ValueError(f'{where} note must be text')
