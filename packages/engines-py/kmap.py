"""Domain: kmap. Karnaugh map minimisation for 2–4 variables with don't-cares, SOP and POS.

explanation_keys emitted:
  kmap.setup            show the truth table and K-map layout
  kmap.group            each prime implicant group identified
  kmap.essential        essential prime implicant identified
  kmap.cover            final cover selected (minimal SOP or POS)
  kmap.result           minimal expression produced

error_category values from check_kmap:
  group_not_power_of_two     a student group has size that is not 1, 2, 4, 8, or 16
  group_not_rectangle        cells do not form a valid K-map rectangle (with wrap)
  group_contains_zero        SOP group includes a 0 cell; POS group includes a 1 cell
  group_contains_dc_only     group covers only don't-care cells
  coverage_incomplete        not all 1s covered (SOP) or not all 0s covered (POS)
  not_minimal                a smaller cover exists
  invalid_format             input cannot be parsed
"""

from grading import verdict

# ---------------------------------------------------------------------------
# K-map geometry
# ---------------------------------------------------------------------------
# Gray-code row/column sequences for the standard K-map layout.
# 2-var: 1 row variable (A), 1 column variable (B)
# 3-var: 2 row variables (AB), 1 column variable (C)
# 4-var: 2 row variables (AB), 2 column variables (CD)

GRAY2 = [0, 1, 3, 2]   # 2-bit Gray code
GRAY1 = [0, 1]          # 1-bit (trivial)

# Map: variables -> (row_sequence, col_sequence)
# Each sequence is the Gray-code order for that axis.
LAYOUT = {
    2: (GRAY1, GRAY1),          # rows index A, cols index B
    3: (GRAY2, GRAY1),          # rows index AB, cols index C
    4: (GRAY2, GRAY2),          # rows index AB, cols index CD
}

VARNAMES = ['A', 'B', 'C', 'D']


def _minterm_to_rc(minterm, variables):
    """Return (row_index, col_index) of a minterm in the K-map grid."""
    rows, cols = LAYOUT[variables]
    n_col_bits = 1 if variables <= 3 else 2
    n_row_bits = variables - n_col_bits
    col_val = minterm & ((1 << n_col_bits) - 1)
    row_val = minterm >> n_col_bits
    return rows.index(row_val), cols.index(col_val)


def _rc_to_minterm(r, c, variables):
    """Return the minterm index at grid position (r, c)."""
    rows, cols = LAYOUT[variables]
    n_col_bits = 1 if variables <= 3 else 2
    return (rows[r] << n_col_bits) | cols[c]


def _grid_shape(variables):
    rows, cols = LAYOUT[variables]
    return len(rows), len(cols)


def _kmap_string(minterms_set, dontcares_set, variables):
    """Return the K-map as a flat string of '0', '1', 'X' in row-major Gray-code order."""
    nrows, ncols = _grid_shape(variables)
    cells = []
    for r in range(nrows):
        for c in range(ncols):
            m = _rc_to_minterm(r, c, variables)
            if m in minterms_set:
                cells.append('1')
            elif m in dontcares_set:
                cells.append('X')
            else:
                cells.append('0')
    return ''.join(cells)


# ---------------------------------------------------------------------------
# Prime implicant enumeration
# ---------------------------------------------------------------------------

def _is_power_of_two(n):
    return n > 0 and (n & (n - 1)) == 0


def _all_groups(minterms_set, dontcares_set, variables):
    """Yield all valid K-map groups (as frozensets of minterms) of 1s and Xs.

    A group is valid when:
    - Its size is a power of 2 (1, 2, 4, 8, 16).
    - Its cells form a rectangular block (possibly wrapping) in the K-map.
    - It contains at least one actual minterm (not only don't-cares).
    """
    nrows, ncols = _grid_shape(variables)
    # Cells that may participate in a SOP group (1s and Xs)
    allowed = minterms_set | dontcares_set

    for h in [1, 2, 4]:           # block height (at most nrows)
        if h > nrows:
            break
        for w in [1, 2, 4]:        # block width (at most ncols)
            if w > ncols:
                break
            if not _is_power_of_two(h * w):
                continue
            for r0 in range(nrows):
                for c0 in range(ncols):
                    cells = frozenset(
                        _rc_to_minterm((r0 + dr) % nrows, (c0 + dc) % ncols, variables)
                        for dr in range(h)
                        for dc in range(w)
                    )
                    # All cells must be allowed (1 or X)
                    if not cells <= allowed:
                        continue
                    # Must contain at least one actual minterm
                    if not (cells & minterms_set):
                        continue
                    yield cells


def _prime_implicants(minterms_set, dontcares_set, variables):
    """Return the set of prime implicants (maximal valid groups).

    A group is a prime implicant if it is not a strict subset of another valid group.
    """
    all_grps = list(_all_groups(minterms_set, dontcares_set, variables))
    # Remove any group that is a strict subset of another
    pis = []
    for g in all_grps:
        if not any(g < other for other in all_grps):
            pis.append(g)
    # Deduplicate
    seen = set()
    result = []
    for g in pis:
        if g not in seen:
            seen.add(g)
            result.append(g)
    return result


# ---------------------------------------------------------------------------
# Minimum cover (Petrick's method for small cases)
# ---------------------------------------------------------------------------

def _petrick(pis, minterms_set):
    """Return a minimum-size list of PI indices that cover all minterms."""
    minterms = sorted(minterms_set)
    if not minterms:
        return []

    # For each minterm, which PIs cover it?
    coverage = {m: [i for i, pi in enumerate(pis) if m in pi] for m in minterms}

    # Greedy + Petrick for small problems (<=16 vars makes this manageable)
    # Build the product-of-sums form and expand
    # Start with essential PIs
    essential_idxs = set()
    uncovered = set(minterms)
    for m in minterms:
        covers = coverage[m]
        if len(covers) == 1:
            essential_idxs.add(covers[0])

    for idx in essential_idxs:
        uncovered -= pis[idx]

    if not uncovered:
        return sorted(essential_idxs)

    # Petrick: build sum-of-products of covering options
    # sop is a list of frozensets; the solution is any one product that evaluates true
    sop = [frozenset(coverage[m]) for m in sorted(uncovered)]

    # Multiply out (distribute) all terms
    result = sop[0:1] if sop else [frozenset()]
    for clause in sop[1:]:
        new_result = set()
        for existing in result:
            for lit in clause:
                combined = existing | {lit}
                new_result.add(combined)
        # Absorb: remove any set that is a superset of another
        new_result = list(new_result)
        absorbed = set()
        for i, a in enumerate(new_result):
            for j, b in enumerate(new_result):
                if i != j and b < a:
                    absorbed.add(i)
        result = [new_result[i] for i in range(len(new_result)) if i not in absorbed]

    # Pick the smallest option (break ties by picking the one with the largest groups)
    best = None
    for option in result:
        combined = essential_idxs | option
        if best is None or len(combined) < len(best):
            best = combined
        elif len(combined) == len(best):
            # Prefer groups that cover more minterms
            if sum(len(pis[i]) for i in combined) > sum(len(pis[i]) for i in best):
                best = combined
    return sorted(best) if best else sorted(essential_idxs)


# ---------------------------------------------------------------------------
# Expression synthesis from a cover
# ---------------------------------------------------------------------------

def _group_to_term_sop(group, variables):
    """Convert a set of minterms (a group) to a SOP product term string.

    Variables that differ across the group are eliminated; the rest determine literals.
    A is MSB.
    """
    n = variables
    # Find which variable positions are constant across all minterms in the group
    group_list = sorted(group)
    if len(group_list) == 1:
        # Single minterm: all variables matter
        bits = format(group_list[0], f'0{n}b')
        return ''.join(VARNAMES[i] + ('' if bits[i] == '1' else "'") for i in range(n))

    # XOR mask: positions that differ
    xor_mask = 0
    for m in group_list:
        xor_mask |= (m ^ group_list[0])

    # Constant positions
    ref = group_list[0]
    term_parts = []
    for i in range(n):
        bit_pos = n - 1 - i  # bit_pos 0 is LSB; variable i is at position (n-1-i) from LSB
        if not (xor_mask >> bit_pos & 1):
            # This variable is constant
            if ref >> bit_pos & 1:
                term_parts.append(VARNAMES[i])
            else:
                term_parts.append(VARNAMES[i] + "'")

    return ''.join(term_parts) if term_parts else '1'


def _group_to_term_pos(group, variables):
    """Convert a set of maxterms (a group of 0s) to a POS sum term string."""
    n = variables
    group_list = sorted(group)
    if len(group_list) == 1:
        bits = format(group_list[0], f'0{n}b')
        return '(' + ' + '.join(VARNAMES[i] + ("'" if bits[i] == '1' else '') for i in range(n)) + ')'

    xor_mask = 0
    for m in group_list:
        xor_mask |= (m ^ group_list[0])

    ref = group_list[0]
    term_parts = []
    for i in range(n):
        bit_pos = n - 1 - i
        if not (xor_mask >> bit_pos & 1):
            if ref >> bit_pos & 1:
                term_parts.append(VARNAMES[i] + "'")
            else:
                term_parts.append(VARNAMES[i])

    inner = ' + '.join(term_parts) if term_parts else '0'
    return '(' + inner + ')'


def _build_expression_sop(cover_groups, variables):
    """Join product terms with ' + '."""
    if not cover_groups:
        return '0'
    terms = [_group_to_term_sop(g, variables) for g in cover_groups]
    # Sort for determinism: shorter terms first, then alphabetical
    terms.sort(key=lambda t: (len(t), t))
    return ' + '.join(terms)


def _build_expression_pos(cover_groups, variables):
    """Join sum terms with multiplication (implicit AND)."""
    if not cover_groups:
        return '1'
    terms = [_group_to_term_pos(g, variables) for g in cover_groups]
    terms.sort(key=lambda t: (len(t), t))
    return ''.join(terms)


# ---------------------------------------------------------------------------
# POS: invert logic (treat 0s as the ones to group)
# ---------------------------------------------------------------------------

def _pos_prime_implicants(minterms_set, dontcares_set, variables):
    """Find prime implicants of the POS form by grouping 0s."""
    total = set(range(1 << variables))
    zeros = total - minterms_set - dontcares_set
    # For POS we group 0s (and don't-cares); dontcares act as wildcards for 0s too
    return _prime_implicants(zeros, dontcares_set, variables), zeros


# ---------------------------------------------------------------------------
# Validation
# ---------------------------------------------------------------------------

FORMS = ('sop', 'pos')


def _validate(minterms, dontcares, variables, form):
    if form not in FORMS:
        raise ValueError(f"form must be 'sop' or 'pos'")
    if not isinstance(variables, int) or isinstance(variables, bool) or variables not in (2, 3, 4):
        raise ValueError('variables must be 2, 3, or 4')
    total = 1 << variables
    if not isinstance(minterms, list) or any(not isinstance(m, int) or isinstance(m, bool) for m in minterms):
        raise ValueError('minterms must be a list of integers')
    if not isinstance(dontcares, list) or any(not isinstance(d, int) or isinstance(d, bool) for d in dontcares):
        raise ValueError('dontcares must be a list of integers')
    for name, lst in (('minterms', minterms), ('dontcares', dontcares)):
        for v in lst:
            if not 0 <= v < total:
                raise ValueError(f'{name} entry {v} is out of range for {variables} variables (0–{total - 1})')
    overlap = set(minterms) & set(dontcares)
    if overlap:
        raise ValueError(f'minterms and dontcares overlap at {sorted(overlap)}')


# ---------------------------------------------------------------------------
# Main trace builder
# ---------------------------------------------------------------------------

def kmap_trace(minterms, dontcares, variables, form='sop'):
    """Return a step trace showing K-map minimisation."""
    _validate(minterms, dontcares, variables, form)
    minterms_set = set(minterms)
    dontcares_set = set(dontcares)

    steps = []
    idx = [0]

    def emit(label, key, state, changed, note=None):
        step = dict(index=idx[0], label=label, state=dict(state), changed=list(changed), explanation_key=key)
        if note:
            step['note'] = note
        steps.append(step)
        idx[0] += 1

    # --- Step 0: setup ---
    map_str = _kmap_string(minterms_set, dontcares_set, variables)
    base_state = dict(
        minterms=sorted(minterms_set),
        dontcares=sorted(dontcares_set),
        variables=variables,
        form=form,
        map=map_str,
        group=None,
        essential=False,
        cover=None,
        expression=None,
    )
    emit(
        f'Load {variables}-variable K-map ({form.upper()}): minterms {sorted(minterms_set)}, don\'t-cares {sorted(dontcares_set)}',
        'kmap.setup',
        base_state,
        [],
    )

    if form == 'sop':
        pis = _prime_implicants(minterms_set, dontcares_set, variables)
        target_set = minterms_set
        group_to_term = _group_to_term_sop
        build_expr = _build_expression_sop
    else:
        pis, target_set = _pos_prime_implicants(minterms_set, dontcares_set, variables)
        group_to_term = _group_to_term_pos
        build_expr = _build_expression_pos

    # Sort PIs for deterministic output: larger groups first, then by sorted minterm list
    pis.sort(key=lambda g: (-len(g), sorted(g)))

    # --- Group steps ---
    cur_state = dict(base_state)
    for pi in pis:
        cur_state['group'] = sorted(pi)
        cur_state['essential'] = False
        cur_state['cover'] = None
        cur_state['expression'] = None
        label = f'Prime implicant: {{{", ".join(str(m) for m in sorted(pi))}}}, size {len(pi)}, term {group_to_term(pi, variables)}'
        emit(label, 'kmap.group', cur_state, ['group'])

    # --- Essential PI steps ---
    # Compute coverage: which PIs cover each required minterm?
    if target_set:
        coverage = {m: [i for i, pi in enumerate(pis) if m in pi] for m in target_set}
        essential_idxs = set()
        for m in target_set:
            if len(coverage[m]) == 1:
                essential_idxs.add(coverage[m][0])

        for idx_e in sorted(essential_idxs):
            pi = pis[idx_e]
            cur_state = dict(base_state)
            cur_state['group'] = sorted(pi)
            cur_state['essential'] = True
            cur_state['cover'] = None
            cur_state['expression'] = None
            label = f'Essential PI: {{{", ".join(str(m) for m in sorted(pi))}}}, term {group_to_term(pi, variables)}'
            emit(label, 'kmap.essential', cur_state, ['group', 'essential'])

    # --- Select minimum cover ---
    if not target_set:
        # All zeros (SOP) or all ones (POS) → trivial result
        cover_groups = []
        cover_list = []
    else:
        cover_idxs = _petrick(pis, target_set)
        cover_groups = [pis[i] for i in cover_idxs]
        cover_list = [sorted(g) for g in cover_groups]

    cur_state = dict(base_state)
    cur_state['group'] = None
    cur_state['essential'] = False
    cur_state['cover'] = cover_list
    cur_state['expression'] = None
    emit(
        f'Cover selected: {len(cover_groups)} group(s)',
        'kmap.cover',
        cur_state,
        ['cover'],
    )

    # --- Result step ---
    expression = build_expr(cover_groups, variables)
    cur_state = dict(cur_state)
    cur_state['expression'] = expression
    emit(
        f'Result: {expression}',
        'kmap.result',
        cur_state,
        ['expression'],
    )

    return {'version': 1, 'domain': 'kmap', 'steps': steps}


# ---------------------------------------------------------------------------
# Checker
# ---------------------------------------------------------------------------

def _is_valid_rectangle(group, variables):
    """Return True if the cells form a valid K-map rectangle with wraparound."""
    if not group:
        return False
    nrows, ncols = _grid_shape(variables)
    positions = [_minterm_to_rc(m, variables) for m in group]
    rows_used = sorted(set(r for r, _ in positions))
    cols_used = sorted(set(c for _, c in positions))

    # Number of distinct rows/cols must each be a power of 2
    if not _is_power_of_two(len(rows_used)) or not _is_power_of_two(len(cols_used)):
        return False

    # Check rows form a contiguous (wrap-around) block
    if not _is_contiguous_wrapped(rows_used, nrows):
        return False
    if not _is_contiguous_wrapped(cols_used, ncols):
        return False

    # Every cell in the rectangular block must be in the group
    expected = set()
    for r in _expand_wrapped(rows_used, nrows):
        for c in _expand_wrapped(cols_used, ncols):
            expected.add(_rc_to_minterm(r, c, variables))

    return expected == set(group)


def _is_contiguous_wrapped(indices, size):
    """Return True if the indices form a contiguous run on a circular axis of `size`."""
    n = len(indices)
    if n == 1:
        return True
    if n == size:
        return True
    # Try all rotations: sorted indices should differ by 1 each step, or wrap once
    s = sorted(indices)
    # Check linear contiguity
    if s[-1] - s[0] == n - 1:
        return True
    # Check wrap-around: gaps between consecutive elements plus the wrap gap
    for start in range(n):
        ok = True
        for step in range(n - 1):
            curr = s[(start + step) % n]
            nxt = s[(start + step + 1) % n]
            if (nxt - curr) % size != 1:
                ok = False
                break
        if ok:
            return True
    return False


def _expand_wrapped(indices, size):
    """Given a set of indices forming a contiguous wrapped block, expand to full list."""
    # Find the starting index of the block
    s = sorted(indices)
    n = len(s)
    # Try to find a starting point where all n consecutive (mod size) are present
    for start_idx in range(n):
        candidate = [(s[start_idx] + i) % size for i in range(n)]
        if set(candidate) == set(s):
            return candidate
    return s


def check_kmap(spec, answer):  # noqa: ARG001
    """Validate a student's groups against the spec.

    spec: {minterms, dontcares, variables, form, groups}
    answer: not used (pass None)
    """
    try:
        minterms = spec['minterms']
        dontcares = spec['dontcares']
        variables = spec['variables']
        form = spec.get('form', 'sop')
        groups = spec['groups']
    except (KeyError, TypeError):
        return verdict(False, 0, None, 'invalid_format')

    try:
        _validate(minterms, dontcares, variables, form)
    except ValueError:
        return verdict(False, 0, None, 'invalid_format')

    if not isinstance(groups, list):
        return verdict(False, 0, None, 'invalid_format')

    minterms_set = set(minterms)
    dontcares_set = set(dontcares)
    total = set(range(1 << variables))

    if form == 'sop':
        forbidden_in_group = total - minterms_set - dontcares_set  # 0 cells
        required_cells = minterms_set
    else:
        zeros = total - minterms_set - dontcares_set
        forbidden_in_group = minterms_set  # 1 cells
        required_cells = zeros

    # Validate each group
    for grp in groups:
        if not isinstance(grp, list):
            return verdict(False, 0, None, 'invalid_format')
        grp_set = set(grp)
        size = len(grp_set)
        if not _is_power_of_two(size):
            return verdict(False, 0, None, 'group_not_power_of_two')
        if not _is_valid_rectangle(grp_set, variables):
            return verdict(False, 0, None, 'group_not_rectangle')
        if grp_set & forbidden_in_group:
            return verdict(False, 0, None, 'group_contains_zero')
        if not (grp_set & (minterms_set if form == 'sop' else (total - minterms_set - dontcares_set))):
            return verdict(False, 0, None, 'group_contains_dc_only')

    # Check coverage
    covered = set()
    for grp in groups:
        covered |= (set(grp) & required_cells)
    if covered != required_cells:
        return verdict(False, 0, None, 'coverage_incomplete')

    # Check minimality: compare against reference engine
    if form == 'sop':
        ref_pis = _prime_implicants(minterms_set, dontcares_set, variables)
        ref_cover_idxs = _petrick(ref_pis, minterms_set)
        ref_size = len(ref_cover_idxs)
    else:
        ref_pis, zeros = _pos_prime_implicants(minterms_set, dontcares_set, variables)
        ref_cover_idxs = _petrick(ref_pis, zeros)
        ref_size = len(ref_cover_idxs)

    if len(groups) > ref_size:
        return verdict(False, 0, None, 'not_minimal')

    return verdict(True, 1.0, None, None)
