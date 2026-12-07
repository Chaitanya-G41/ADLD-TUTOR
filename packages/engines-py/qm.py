"""Domain: qm. Quine-McCluskey minimisation: tabulation, prime implicant chart, essential PIs, don't-cares.

explanation_keys emitted:
  qm.setup              initial groups by number of 1-bits in the index
  qm.combine            two terms combined into a new term (one bit difference → dash)
  qm.prime              term marked as a prime implicant (cannot be combined further)
  qm.chart              prime implicant chart constructed
  qm.essential          essential prime implicant identified (covers a minterm uniquely)
  qm.cover              final minimum cover selected
  qm.result             minimal SOP expression

error_category values from check_qm:
  wrong_prime_implicants   the set of prime implicants is incorrect
  wrong_essential_pis      essential PIs identified incorrectly
  coverage_incomplete      not all minterms covered
  not_minimal              cover is larger than necessary
  invalid_format           cannot parse input
"""

from grading import verdict as _verdict

# ---------------------------------------------------------------------------
# Internal helpers
# ---------------------------------------------------------------------------

def _popcount(n):
    return bin(n).count('1')


def _int_to_term(value, variables):
    """Convert an integer minterm index to a '0'/'1' string (MSB first)."""
    return format(value, f'0{variables}b')


def _term_minterms(term):
    """Return the list of integer minterm indices that a term (with dashes) covers."""
    dash_positions = [i for i, ch in enumerate(term) if ch == '-']
    n = len(term)
    base = 0
    for i, ch in enumerate(term):
        if ch == '1':
            base |= (1 << (n - 1 - i))
    results = []
    for mask in range(1 << len(dash_positions)):
        value = base
        for bit_idx, pos in enumerate(dash_positions):
            if mask & (1 << bit_idx):
                value |= (1 << (n - 1 - pos))
        results.append(value)
    results.sort()
    return results


def _combine(term_a, term_b):
    """Return the combined term string if the two terms differ in exactly one non-dash bit, else None."""
    if len(term_a) != len(term_b):
        return None
    diffs = []
    for i, (a, b) in enumerate(zip(term_a, term_b)):
        if a != b:
            # Both must be '0' or '1' (not '-') at this position
            if a == '-' or b == '-':
                return None
            diffs.append(i)
    if len(diffs) != 1:
        return None
    result = list(term_a)
    result[diffs[0]] = '-'
    return ''.join(result)


def _term_to_literal(term, variables):
    """Convert a term string to a SOP literal string like A'B C'."""
    var_names = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'[:variables]
    parts = []
    for i, ch in enumerate(term):
        if ch == '1':
            parts.append(var_names[i])
        elif ch == '0':
            parts.append(var_names[i] + "'")
        # '-' means variable doesn't appear
    return ''.join(parts) if parts else '1'


def _expression_from_cover(cover, variables):
    """Build the minimal SOP expression string from the cover list."""
    if not cover:
        return '0'
    terms = [_term_to_literal(term, variables) for term, _ in cover]
    # Remove duplicates while preserving order
    seen = set()
    unique = []
    for t in terms:
        if t not in seen:
            seen.add(t)
            unique.append(t)
    return ' + '.join(unique)


def _eval_expression(cover, variables, value):
    """Evaluate the cover on a single input (integer 0..2^variables-1). Returns 1 or 0."""
    for term, _ in cover:
        match = True
        for i, ch in enumerate(term):
            bit = (value >> (variables - 1 - i)) & 1
            if ch == '1' and bit != 1:
                match = False
                break
            if ch == '0' and bit != 0:
                match = False
                break
        if match:
            return 1
    return 0


# ---------------------------------------------------------------------------
# Validation
# ---------------------------------------------------------------------------

def _validate(minterms, dontcares, variables):
    if not isinstance(variables, int) or isinstance(variables, bool) or not 2 <= variables <= 6:
        raise ValueError('variables must be an integer from 2 to 6')
    limit = 1 << variables
    if not isinstance(minterms, list) or not minterms:
        raise ValueError('minterms must be a non-empty list')
    if not isinstance(dontcares, list):
        raise ValueError('dontcares must be a list')
    all_terms = []
    for name, lst in (('minterms', minterms), ('dontcares', dontcares)):
        for v in lst:
            if not isinstance(v, int) or isinstance(v, bool) or not 0 <= v < limit:
                raise ValueError(f'{name} values must be integers in 0..{limit - 1}')
            all_terms.append((name, v))
    if set(minterms) & set(dontcares):
        raise ValueError('minterms and dontcares must not overlap')
    if len(set(minterms)) != len(minterms):
        raise ValueError('minterms must not contain duplicates')
    if len(set(dontcares)) != len(dontcares):
        raise ValueError('dontcares must not contain duplicates')


# ---------------------------------------------------------------------------
# Core QM tabulation
# ---------------------------------------------------------------------------

def _tabulate(minterms, dontcares, variables):
    """
    Returns (prime_implicants, combine_steps, prime_steps).
    prime_implicants: list of (term_str, covered_minterms_in_original_minterms)
    combine_steps: list of dicts with term_a, term_b, result, group_a, group_b
    prime_steps: list of dicts with term, minterms_covered (only original minterms)
    """
    # All terms to work with (minterms + dontcares), represented as strings
    all_indices = sorted(set(minterms) | set(dontcares))
    minterm_set = set(minterms)

    # Initial groups: map from popcount to list of term strings
    # We track which original minterms (not dontcares) each term covers
    # Working representation: set of term strings, with a "used" marker
    # Group structure: dict of int -> list of term strings
    current_terms = {_int_to_term(idx, variables) for idx in all_indices}

    # Build initial groups by popcount of the original integer
    init_groups = {}
    for idx in all_indices:
        pc = _popcount(idx)
        if pc not in init_groups:
            init_groups[pc] = []
        init_groups[pc].append(_int_to_term(idx, variables))
    # Sort terms within each group for determinism
    for pc in init_groups:
        init_groups[pc].sort()

    combine_steps = []
    prime_steps = []
    prime_implicants = []

    # We need to track which terms have been used in a combination
    # Iterative combining: each round produces a new generation
    generation = {}
    for pc, terms_list in init_groups.items():
        generation[pc] = list(dict.fromkeys(terms_list))  # deduplicate, preserve order

    all_ever_used = set()

    while True:
        used_this_round = set()
        new_generation = {}
        sorted_pcs = sorted(generation.keys())

        for i in range(len(sorted_pcs) - 1):
            pc_a = sorted_pcs[i]
            pc_b = sorted_pcs[i + 1]
            group_a = generation[pc_a]
            group_b = generation[pc_b]
            for term_a in group_a:
                for term_b in group_b:
                    combined = _combine(term_a, term_b)
                    if combined is not None:
                        used_this_round.add(term_a)
                        used_this_round.add(term_b)
                        new_pc = pc_a  # combined term's popcount group (by convention, lower group)
                        if new_pc not in new_generation:
                            new_generation[new_pc] = []
                        if combined not in new_generation[new_pc]:
                            new_generation[new_pc].append(combined)
                            combine_steps.append({
                                'term_a': term_a,
                                'term_b': term_b,
                                'result': combined,
                                'group_a': pc_a,
                                'group_b': pc_b,
                            })

        # Terms in this generation that were NOT used are prime implicants
        for pc, terms_list in sorted(generation.items()):
            for term in terms_list:
                if term not in used_this_round and term not in all_ever_used:
                    # Find which original minterms this covers
                    covered = [m for m in _term_minterms(term) if m in minterm_set]
                    if covered:  # only record if it covers at least one original minterm
                        prime_implicants.append((term, covered))
                        prime_steps.append({'term': term, 'minterms_covered': covered})

        all_ever_used.update(used_this_round)

        if not new_generation:
            break
        generation = new_generation

    # Deduplicate prime implicants (same term string)
    seen_pi_terms = set()
    unique_pis = []
    unique_prime_steps = []
    for (term, covered) in prime_implicants:
        if term not in seen_pi_terms:
            seen_pi_terms.add(term)
            unique_pis.append((term, covered))
            unique_prime_steps.append({'term': term, 'minterms_covered': covered})

    return unique_pis, combine_steps, unique_prime_steps


def _find_essential_and_cover(prime_implicants, minterms):
    """
    Returns (essential_pis, cover, essential_steps).
    essential_pis: list of (term, covered, essential_minterm) where essential_minterm is the minterm
                   uniquely covered by this PI
    cover: list of (term, covered) forming minimum cover
    essential_steps: list of dicts
    """
    minterm_set = set(minterms)
    # Build chart: minterm -> list of PIs that cover it
    chart = {m: [] for m in minterms}
    for term, covered in prime_implicants:
        for m in covered:
            if m in chart:
                chart[m].append((term, covered))

    essential_pis = []
    essential_steps = []
    cover = []
    covered_minterms = set()

    # Find essential PIs: minterms covered by exactly one PI
    for m in sorted(minterms):
        pis_for_m = chart[m]
        if len(pis_for_m) == 1:
            term, cov = pis_for_m[0]
            # Check this PI hasn't been added yet
            if not any(t == term for t, _ in cover):
                cover.append((term, cov))
                covered_minterms.update(cov)
                essential_pis.append((term, cov, m))
                essential_steps.append({'term': term, 'minterms_covered': cov, 'essential_minterm': m})

    # Greedy cover for remaining minterms
    remaining = minterm_set - covered_minterms
    # Sort PIs by coverage (most minterms first) for determinism
    remaining_pis = [(term, cov) for term, cov in prime_implicants
                     if not any(t == term for t, _ in cover)]
    while remaining:
        best = None
        best_count = -1
        for term, cov in sorted(remaining_pis, key=lambda x: x[0]):
            count = sum(1 for m in cov if m in remaining)
            if count > best_count:
                best_count = count
                best = (term, cov)
        if best is None or best_count == 0:
            break
        cover.append(best)
        covered_minterms.update(best[1])
        remaining -= set(best[1])
        remaining_pis = [(t, c) for t, c in remaining_pis if t != best[0]]

    return essential_pis, cover, essential_steps


# ---------------------------------------------------------------------------
# Public API
# ---------------------------------------------------------------------------

def qm_trace(minterms, dontcares=None, variables=4):
    """Return a step trace for the full Quine-McCluskey tabulation."""
    if dontcares is None:
        dontcares = []
    _validate(minterms, dontcares, variables)

    # Convert minterms list to sorted for determinism
    minterms = sorted(set(minterms))
    dontcares = sorted(set(dontcares))

    # Build initial groups for step 0 state
    all_indices = sorted(set(minterms) | set(dontcares))
    init_groups = {}
    for idx in all_indices:
        pc = _popcount(idx)
        key = str(pc)
        if key not in init_groups:
            init_groups[key] = []
        init_groups[key].append(idx)

    steps = []

    def add(label, key, state, changed, note=None):
        step = dict(index=len(steps), label=label, state=dict(state),
                    changed=list(changed), explanation_key=key)
        if note:
            step['note'] = note
        steps.append(step)

    # Step 0: setup
    add(
        f'Group {len(minterms)} minterm{"s" if len(minterms) != 1 else ""} by number of 1-bits',
        'qm.setup',
        {'minterms': minterms, 'dontcares': dontcares, 'variables': variables, 'groups': init_groups},
        [],
    )

    # Tabulation
    prime_implicants, combine_steps, prime_steps = _tabulate(minterms, dontcares, variables)

    # Combine steps
    for cs in combine_steps:
        add(
            f'Combine {cs["term_a"]} and {cs["term_b"]} \u2192 {cs["result"]}',
            'qm.combine',
            {'term_a': cs['term_a'], 'term_b': cs['term_b'], 'result': cs['result'],
             'group_a': cs['group_a'], 'group_b': cs['group_b']},
            ['result'],
        )

    # Prime implicant steps
    for ps in prime_steps:
        add(
            f'{ps["term"]} cannot combine further: prime implicant covering {ps["minterms_covered"]}',
            'qm.prime',
            {'term': ps['term'], 'minterms_covered': ps['minterms_covered']},
            ['term'],
        )

    # Chart step
    add(
        'Build the prime implicant chart',
        'qm.chart',
        {'prime_implicants': [[t, c] for t, c in prime_implicants], 'minterms': minterms},
        ['prime_implicants'],
    )

    # Essential PIs and cover
    essential_pis, cover, essential_steps = _find_essential_and_cover(prime_implicants, minterms)

    for es in essential_steps:
        add(
            f'{es["term"]} is essential: only PI covering minterm {es["essential_minterm"]}',
            'qm.essential',
            {'term': es['term'], 'minterms_covered': es['minterms_covered'],
             'essential_minterm': es['essential_minterm']},
            ['term'],
        )

    # Cover step
    uncovered = sorted(set(minterms) - set(m for _, cov in cover for m in cov))
    add(
        'Select minimum cover',
        'qm.cover',
        {'cover': [[t, c] for t, c in cover], 'uncovered': uncovered},
        ['cover'],
    )

    # Result step
    expression = _expression_from_cover(cover, variables)
    add(
        f'Minimal SOP: {expression}',
        'qm.result',
        {'expression': expression,
         'prime_implicants': [[t, c] for t, c in prime_implicants],
         'cover': [[t, c] for t, c in cover]},
        ['expression'],
    )

    return {'version': 1, 'domain': 'qm', 'steps': steps}


def check_qm(spec, answer):
    """
    spec: {"minterms": [...], "dontcares": [...], "variables": N}
    answer: {"prime_implicants": [["0-10", [2,6]], ...], "essential": ["0-10", ...],
             "cover": [["0-10", [2,6]], ...]}
    """
    try:
        minterms = list(spec['minterms'])
        dontcares = list(spec.get('dontcares', []))
        variables = int(spec['variables'])
        _validate(minterms, dontcares, variables)
        if not isinstance(answer, dict):
            return _verdict(False, 0, None, 'invalid_format')
        raw_pis = answer.get('prime_implicants', [])
        raw_essential = answer.get('essential', [])
        raw_cover = answer.get('cover', [])
        if not isinstance(raw_pis, list) or not isinstance(raw_essential, list) or not isinstance(raw_cover, list):
            return _verdict(False, 0, None, 'invalid_format')
    except (KeyError, TypeError, ValueError):
        return _verdict(False, 0, None, 'invalid_format')

    minterms = sorted(set(minterms))
    dontcares = sorted(set(dontcares))
    expected_trace = qm_trace(minterms, dontcares, variables)
    expected_steps = expected_trace['steps']

    # Extract expected PIs from the chart step
    chart_step = next(s for s in expected_steps if s['explanation_key'] == 'qm.chart')
    expected_pi_terms = {t for t, _ in chart_step['state']['prime_implicants']}

    # Check prime implicants
    try:
        given_pi_terms = {str(t) for t in raw_pis} if all(isinstance(x, str) for x in raw_pis) \
            else {str(t) for t, _ in raw_pis}
    except (TypeError, ValueError):
        return _verdict(False, 0, None, 'invalid_format')

    if given_pi_terms != expected_pi_terms:
        return _verdict(False, 0, None, 'wrong_prime_implicants')

    # Extract expected essential PIs
    essential_steps = [s for s in expected_steps if s['explanation_key'] == 'qm.essential']
    expected_essential_terms = {s['state']['term'] for s in essential_steps}
    given_essential_terms = {str(t) for t in raw_essential}
    if given_essential_terms != expected_essential_terms:
        return _verdict(False, 0, None, 'wrong_essential_pis')

    # Check coverage
    minterm_set = set(minterms)
    try:
        covered = set()
        for item in raw_cover:
            if isinstance(item, (list, tuple)) and len(item) == 2:
                term = str(item[0])
            else:
                term = str(item)
            covered.update(_term_minterms(term))
        covered &= minterm_set
    except (TypeError, ValueError):
        return _verdict(False, 0, None, 'invalid_format')

    if covered < minterm_set:
        return _verdict(False, 0, None, 'coverage_incomplete')

    # Check minimality: compare cover size to engine's cover
    cover_step = next(s for s in expected_steps if s['explanation_key'] == 'qm.cover')
    expected_cover_size = len(cover_step['state']['cover'])
    if len(raw_cover) > expected_cover_size:
        return _verdict(False, 0, None, 'not_minimal')

    return _verdict(True, 1.0, None, None)
