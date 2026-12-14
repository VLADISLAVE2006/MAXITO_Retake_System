from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.api.dependencies import require_admin
from app.api.v1 import teacher as teacher_api
from app.api.v1.teacher import now_moscow, upcoming
from app.core.database import get_db
from app.models import ControlledDiscipline, DayRetake, Discipline, Registration, SchedulePeriod, Student, StudentDebt, StudentGroup, Teacher, TimeSlot, User
from app.models.enums import RegistrationStatus, RetakeStatus
from app.schemas.admin import (AdminDashboard, AdminDebt, AdminDisciplineCard,
                               AdminDisciplineDetail, AdminRetake, AdminRetakeCreate, AdminRetakeResult, AdminStatistics)
from app.schemas.schedule_period import SchedulePeriodRead, SchedulePeriodUpdate
from app.schemas.teacher import ReplacementTeacher, RetakeCreate, RetakeUpdate

router = APIRouter(prefix='/admin', tags=['admin'], dependencies=[Depends(require_admin)])


@router.get('/disciplines/{discipline_id}/teachers', response_model=list[ReplacementTeacher])
def discipline_teachers(discipline_id: int, db: Session = Depends(get_db)):
    if db.get(Discipline, discipline_id) is None:
        raise HTTPException(404, 'Discipline not found')
    rows = db.execute(select(Teacher.id, User.full_name).join(User, User.id == Teacher.user_id)
                      .join(ControlledDiscipline, ControlledDiscipline.teacher_id == Teacher.id)
                      .where(ControlledDiscipline.discipline_id == discipline_id)
                      .order_by(User.full_name, Teacher.id))
    return [ReplacementTeacher(id=ident, full_name=name) for ident, name in rows]


def responsible_teacher(db, retake_id):
    retake = db.get(DayRetake, retake_id)
    if retake is None:
        raise HTTPException(404, 'Retake not found')
    return db.get(Teacher, retake.responsible_teacher_id)


@router.post('/retakes', response_model=AdminRetakeResult, status_code=201)
def create_retake(data: AdminRetakeCreate, user: User = Depends(require_admin), db: Session = Depends(get_db)):
    teacher = db.get(Teacher, data.responsible_teacher_id)
    if teacher is None:
        raise HTTPException(404, 'Teacher not found')
    fields = data.model_dump(exclude={'responsible_teacher_id'})
    return teacher_api.create_retake_for_teacher(db, RetakeCreate(**fields), teacher, user.id)


@router.patch('/retakes/{retake_id}', response_model=AdminRetakeResult)
def edit_retake(retake_id: int, data: RetakeUpdate, db: Session = Depends(get_db)):
    return teacher_api.edit_retake(retake_id, data, responsible_teacher(db, retake_id), db)


@router.delete('/retakes/{retake_id}', status_code=204)
def cancel_retake(retake_id: int, db: Session = Depends(get_db)):
    return teacher_api.cancel_retake(retake_id, responsible_teacher(db, retake_id), db)


@router.get('/schedule-period', response_model=SchedulePeriodRead)
def get_schedule_period(db: Session = Depends(get_db)):
    period = db.get(SchedulePeriod, 1)
    return period if period else SchedulePeriodRead(start_date=None, end_date=None)


@router.put('/schedule-period', response_model=SchedulePeriodRead)
def set_schedule_period(data: SchedulePeriodUpdate, db: Session = Depends(get_db)):
    period = db.scalar(select(SchedulePeriod).where(SchedulePeriod.id == 1).with_for_update())
    if period is None:
        period = SchedulePeriod(id=1)
        db.add(period)
    period.start_date = data.start_date
    period.end_date = data.end_date
    db.commit()
    return period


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
