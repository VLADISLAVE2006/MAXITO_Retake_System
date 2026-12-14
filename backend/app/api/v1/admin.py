from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.api.dependencies import require_admin
from app.api.v1.teacher import now_moscow, upcoming
from app.core.database import get_db
from app.models import DayRetake, Discipline, Registration, Student, StudentDebt, StudentGroup, Teacher, TimeSlot, User
from app.models.enums import RegistrationStatus, RetakeStatus
from app.schemas.admin import (AdminDashboard, AdminDebt, AdminDisciplineCard,
                               AdminDisciplineDetail, AdminRetake, AdminStatistics)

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


@router.get('/disciplines/{discipline_id}', response_model=AdminDisciplineDetail)
def discipline_detail(discipline_id: int, db: Session = Depends(get_db)):
    discipline = db.get(Discipline, discipline_id)
    if discipline is None:
        raise HTTPException(404, 'Discipline not found')

    debt_rows = db.execute(
        select(StudentDebt, Student, User.full_name, StudentGroup.name)
        .join(Student, Student.id == StudentDebt.student_id)
        .join(User, User.id == Student.user_id)
        .join(StudentGroup, StudentGroup.id == Student.group_id)
        .where(StudentDebt.discipline_id == discipline_id)
        .order_by(User.full_name, Student.id, StudentDebt.id)
    ).all()
    debts = [AdminDebt(debt_id=debt.id, student_id=student.id, full_name=name,
                       group_name=group, semester_id=debt.semester_id,
                       current_points=debt.current_points, deadline=debt.deadline)
             for debt, student, name, group in debt_rows]
    counts = (select(Registration.day_retake_id, func.count(Registration.id).label('count'))
              .where(Registration.status == RegistrationStatus.active)
              .group_by(Registration.day_retake_id).subquery())
    retake_rows = db.execute(
        select(DayRetake, User.full_name, TimeSlot, func.coalesce(counts.c.count, 0))
        .join(Teacher, Teacher.id == DayRetake.responsible_teacher_id)
        .join(User, User.id == Teacher.user_id)
        .join(TimeSlot, TimeSlot.id == DayRetake.time_slot_id)
        .outerjoin(counts, counts.c.day_retake_id == DayRetake.id)
        .where(DayRetake.discipline_id == discipline_id)
        .order_by(DayRetake.date, TimeSlot.start_time, DayRetake.id)
    ).all()
    retakes = [AdminRetake(id=retake.id, responsible_teacher_id=retake.responsible_teacher_id,
                           teacher_name=name, date=retake.date, time_slot=slot,
                           aud_number=retake.aud_number, projected_count=retake.projected_count,
                           registered_count=count, status=retake.status)
               for retake, name, slot, count in retake_rows]
    return AdminDisciplineDetail(id=discipline.id, name=discipline.name,
                                 assessment_type=discipline.assessment_type,
                                 groups=sorted({debt.group_name for debt in debts}),
                                 debtors_count=len({debt.student_id for debt in debts}),
                                 debts=debts, retakes=retakes)
