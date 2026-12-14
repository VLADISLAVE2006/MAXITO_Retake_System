from app.models.enums import AssessmentType


def calculate_recommendation(debtor_ids, groups_by_student, candidate_type, candidate_slot):
    unavailable = 0
    reasons = {'exam_conflict': 0, 'daily_limit_conflict': 0, 'time_slot_conflict': 0}
    for student_id in debtor_ids:
        groups = list(groups_by_student.get(student_id, {}).values())
        exam_conflict = bool(groups) and (candidate_type != AssessmentType.credit or
                                          any(kind != AssessmentType.credit for kind, _ in groups))
        daily_conflict = candidate_type == AssessmentType.credit and sum(
            kind == AssessmentType.credit for kind, _ in groups) >= 2
        slot_conflict = any(slots == {candidate_slot} for _, slots in groups)
        if exam_conflict or daily_conflict or slot_conflict:
            unavailable += 1
        reasons['exam_conflict'] += int(exam_conflict)
        reasons['daily_limit_conflict'] += int(daily_conflict)
        reasons['time_slot_conflict'] += int(slot_conflict)
    total = len(debtor_ids)
    available = total - unavailable
    return {'total_debtors': total, 'available_debtors': available, 'unavailable_debtors': unavailable,
            'availability_percentage': round(available * 100 / total, 2) if total else 0.0,
            'conflict_reasons': reasons}
