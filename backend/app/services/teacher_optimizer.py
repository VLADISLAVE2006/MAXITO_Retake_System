"""Potential availability; no registrations or persistence involved."""
from collections.abc import Mapping, Iterable
from app.services.retake_rules import RetakeSlot, compatible


def evaluate(potential: RetakeSlot, audience: Iterable[int],
             alternatives: Mapping[int, Mapping[int, Iterable[RetakeSlot]]]) -> dict:
    students = set(audience)
    reasons = dict(exam_conflict=0, daily_limit_conflict=0, time_slot_conflict=0)
    unavailable = 0
    for student in students:
        groups = [tuple(options) for options in alternatives.get(student, {}).values()]
        groups = [g for g in groups if g]
        exam = bool(groups) and (potential.exam or any(g[0].exam for g in groups))
        limit = not potential.exam and sum(not g[0].exam for g in groups) >= 2
        overlap = any(all(o.slot == potential.slot for o in g) for g in groups)
        for key, flag in zip(reasons, (exam, limit, overlap)):
            reasons[key] += int(flag)
        # With at most two credits or one exam, only zero or one other
        # debt can coexist with PP. No combinatorial search is necessary.
        feasible = not groups or (len(groups) == 1 and any(compatible(o, [potential]) for o in groups[0]))
        unavailable += int(not feasible)
    n = len(students)
    return dict(total_debtors=n, available_debtors=n-unavailable,
                unavailable_debtors=unavailable,
                availability_percentage=round(100*(n-unavailable)/n, 2) if n else 0.0,
                conflict_reasons=reasons)
