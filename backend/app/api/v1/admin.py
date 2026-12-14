from typing import Literal

from fastapi import APIRouter, Depends
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.api.dependencies import require_admin
from app.api.v1.teacher import now_moscow, upcoming
from app.core.database import get_db
from app.models import DayRetake, Discipline, Student, StudentDebt, StudentGroup, TimeSlot
from app.models.enums import RetakeStatus
from app.schemas.admin import AdminDashboard, AdminDisciplineCard, AdminStatistics

router = APIRouter(prefix='/admin', tags=['admin'], dependencies=[Depends(require_admin)])


@router.get('/disciplines', response_model=AdminDashboard)
def disciplines(status: Literal['scheduled', 'not_scheduled'] | None = None, db: Session = Depends(get_db)):
    now = now_moscow()
    counts = (select(DayRetake.discipline_id, func.count(DayRetake.id).label('count'))
              .join(TimeSlot, TimeSlot.id == DayRetake.time_slot_id)
              .where(DayRetake.status == RetakeStatus.scheduled, upcoming(now))
              .group_by(DayRetake.discipline_id).subquery())
    rows = db.execute(
        select(Discipline.id, Discipline.name, Discipline.assessment_type,
               func.count(func.distinct(StudentDebt.student_id)), func.coalesce(counts.c.count, 0))
        .join(StudentDebt, StudentDebt.discipline_id == Discipline.id)
        .outerjoin(counts, counts.c.discipline_id == Discipline.id)
        .group_by(Discipline.id, Discipline.name, Discipline.assessment_type, counts.c.count)
        .order_by(Discipline.name, Discipline.id)
    ).all()
    group_rows = db.execute(
        select(StudentDebt.discipline_id, StudentGroup.name)
        .join(Student, Student.id == StudentDebt.student_id)
        .join(StudentGroup, StudentGroup.id == Student.group_id)
        .distinct().order_by(StudentGroup.name)
    ).all()
    groups = {}
    for discipline_id, name in group_rows:
        groups.setdefault(discipline_id, []).append(name)
    cards = [AdminDisciplineCard(id=i, name=name, assessment_type=kind, debtors_count=count,
                                  groups=groups.get(i, []), upcoming_retakes=retakes,
                                  status='scheduled' if retakes else 'not_scheduled')
             for i, name, kind, count, retakes in rows]
    scheduled = sum(card.status == 'scheduled' for card in cards)
    total_students = db.scalar(select(func.count(func.distinct(StudentDebt.student_id))))
    total_retakes = db.scalar(select(func.count(DayRetake.id)).join(TimeSlot, TimeSlot.id == DayRetake.time_slot_id)
                              .where(DayRetake.status == RetakeStatus.scheduled, upcoming(now)))
    statistics = AdminStatistics(total_disciplines=len(cards), scheduled_disciplines=scheduled,
                                 unscheduled_disciplines=len(cards) - scheduled,
                                 total_students=total_students,
                                 upcoming_retakes=total_retakes)
    return AdminDashboard(statistics=statistics,
                          disciplines=[card for card in cards if status is None or card.status == status])
