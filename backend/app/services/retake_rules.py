"""Shared daily retake constraints, independent of persistence and weights."""
from dataclasses import dataclass
from datetime import date


@dataclass(frozen=True)
class RetakeSlot:
    day: date
    slot: int
    exam: bool


def compatible(o, chosen):
    same_day = [p for p in chosen if p.day == o.day]
    if any(p.slot == o.slot for p in same_day):
        return False
    if o.exam:
        return not same_day
    return len(same_day) < 2 and not any(p.exam for p in same_day)
