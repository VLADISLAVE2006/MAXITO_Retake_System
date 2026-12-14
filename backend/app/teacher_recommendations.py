from sqlalchemy import select

from app.models import DayRetake, Discipline, StudentDebt
from app.models.enums import RetakeStatus
from app.teacher_optimizer import calculate_recommendation


def recommendations(db, discipline, day, slot_id):
    audience = (select(StudentDebt.student_id).where(StudentDebt.discipline_id == discipline.id,
                StudentDebt.current_points >= 10, StudentDebt.deadline >= day).distinct())
    student_ids = set(db.scalars(audience).all())
    groups = {}
    if student_ids:
        rows = db.execute(
            select(StudentDebt.student_id, StudentDebt.id, Discipline.assessment_type, DayRetake.time_slot_id)
            .join(Discipline, Discipline.id == StudentDebt.discipline_id)
            .join(DayRetake, DayRetake.discipline_id == StudentDebt.discipline_id)
            .where(StudentDebt.student_id.in_(audience), StudentDebt.discipline_id != discipline.id,
                   DayRetake.date == day, DayRetake.status == RetakeStatus.scheduled)
        )
        for student_id, debt_id, kind, other_slot_id in rows:
            student_groups = groups.setdefault(student_id, {})
            if debt_id not in student_groups:
                student_groups[debt_id] = (kind, set())
            student_groups[debt_id][1].add(other_slot_id)
    return calculate_recommendation(student_ids, groups, discipline.assessment_type, slot_id)
