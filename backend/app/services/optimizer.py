from dataclasses import dataclass
from time import monotonic

@dataclass(frozen=True)
class Option:
    debt: int
    retake: int
    day: object
    slot: int
    exam: bool
    cost: int


def compatible(o, chosen):
    same_day = [p for p in chosen if p.day == o.day]
    if any(p.slot == o.slot for p in same_day):
        return False
    if o.exam:
        return not same_day
    return len(same_day) < 2 and not any(p.exam for p in same_day)


def optimize(options, fixed, mandatory, base, original, seconds=3):
    """Lexicographic bounded search; no database access or mutation."""
    end = monotonic() + seconds
    best = None
    best_key = None
    timed_out = False
    def score(chosen):
        return sum(base.get(d, 0) for d in {o.day for o in chosen}) + sum(o.cost for o in chosen)
    def visit(remaining, chosen, selected):
        nonlocal best, best_key, timed_out
        if monotonic() >= end:
            timed_out = True
            return
        if best_key is not None and len(selected)+len(remaining) < -best_key[0]:
            return
        if not remaining:
            key = (-len(selected), score(chosen), sum(original.get(o.debt, o.retake)!=o.retake for o in selected))
            if best_key is None or key < best_key:
                best, best_key = tuple(selected), key
            return
        day_weights = dict(base)
        for o in chosen:
            day_weights[o.day] = day_weights.get(o.day, 0) + o.cost
        def day_weight(o):
            return day_weights.get(o.day, 0) + o.cost
        available = {d: sorted((o for o in options[d] if compatible(o, chosen)), key=lambda o:(day_weight(o),o.retake)) for d in remaining}
        def priority(d):
            a = available[d]
            regret = day_weight(a[1])-day_weight(a[0]) if len(a)>1 else float('inf')
            return (len(a), -regret, d)
        d = min(remaining, key=priority)
        rest = remaining-{d}
        for o in available[d]:
            visit(rest, chosen+[o], selected+[o])
            if timed_out: return
        if d not in mandatory:
            visit(rest, chosen, selected)
    if any(not compatible(o, fixed[:i]) for i, o in enumerate(fixed)):
        return None, None, False
    # Seed with unchanged existing registrations, even if legacy data conflict.
    # Only use a seed if it is compatible; otherwise report no feasible result.
    seed = [o for d in mandatory for o in options[d] if o.retake == original[d]]
    if len(seed)==len(mandatory) and all(compatible(o, fixed+seed[:i]) for i,o in enumerate(seed)):
        best = tuple(seed)
        best_key = (-len(seed), score(fixed+seed), 0)
    visit(set(options), list(fixed), [])
    return best, best_key, timed_out
