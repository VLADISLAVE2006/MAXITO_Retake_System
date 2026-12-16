from typing import Literal
from datetime import date
from io import BytesIO

from fastapi import APIRouter, Depends, HTTPException, Query, Response
from openpyxl import Workbook
from openpyxl.styles import Font
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.api.dependencies import require_admin
from app.api.v1 import teacher as teacher_api
from app.api.v1.teacher import now_moscow, upcoming
from app.api.v1.teacher_recommendations import calculate_daily_availability, calculate_recommendations
from app.core.database import get_db
from app.models import ControlledDiscipline, DayRetake, Discipline, Registration, SchedulePeriod, Student, StudentDebt, StudentGroup, Semester, Teacher, TimeSlot, User
from app.models.enums import RegistrationStatus, RetakeStatus
from app.schemas.admin import (AdminCalendarRetake, AdminDashboard, AdminDebt, AdminDisciplineCard, AdminGroup,
                               AdminDisciplineDetail, AdminRetake, AdminRetakeCreate, AdminRetakeResult, AdminStatistics)
from app.schemas.schedule_period import SchedulePeriodRead, SchedulePeriodUpdate
from app.schemas.teacher import ParticipantRead, ReplacementTeacher, RetakeCreate, RetakeUpdate
from app.schemas.teacher_recommendation import SlotAvailabilityRead, TeacherRecommendationRead

router = APIRouter(prefix='/admin', tags=['admin'], dependencies=[Depends(require_admin)])


@router.get('/recommendations', response_model=TeacherRecommendationRead)
def recommendations(discipline_id: int, date: date, time_slot_id: int, db: Session = Depends(get_db)):
    return calculate_recommendations(db, discipline_id, date, time_slot_id)


@router.get('/availability', response_model=list[SlotAvailabilityRead])
def availability(discipline_id: int, date: date, db: Session = Depends(get_db)):
    return calculate_daily_availability(db, discipline_id, date)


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


def calendar_query():
    counts = (select(Registration.day_retake_id, func.count(Registration.id).label('count'))
              .where(Registration.status == RegistrationStatus.active)
              .group_by(Registration.day_retake_id).subquery())
    return (select(DayRetake, Discipline, User.full_name, TimeSlot, func.coalesce(counts.c.count, 0))
            .join(Discipline, Discipline.id == DayRetake.discipline_id)
            .join(Teacher, Teacher.id == DayRetake.responsible_teacher_id)
            .join(User, User.id == Teacher.user_id)
            .join(TimeSlot, TimeSlot.id == DayRetake.time_slot_id)
            .outerjoin(counts, counts.c.day_retake_id == DayRetake.id))


def calendar_items(db, rows):
    discipline_ids = {row[0].discipline_id for row in rows}
    groups = {}
    if discipline_ids:
        group_rows = db.execute(
            select(StudentDebt.discipline_id, StudentGroup.id, StudentGroup.name)
            .join(Student, Student.id == StudentDebt.student_id)
            .join(StudentGroup, StudentGroup.id == Student.group_id)
            .where(StudentDebt.discipline_id.in_(discipline_ids))
            .distinct().order_by(StudentGroup.name, StudentGroup.id)
        )
        for discipline_id, group_id, name in group_rows:
            groups.setdefault(discipline_id, []).append(AdminGroup(id=group_id, name=name))
    now = now_moscow()
    def permissions(r, discipline, name, slot, count):
        item = teacher_api.read_retake((r, discipline.name, name, slot, count), db.get(Teacher, r.responsible_teacher_id), now)
        return item.model_dump(include={"elapsed", "can_edit", "can_cancel", "can_replace_teacher", "edit_deadline"})
    return [AdminCalendarRetake(id=r.id, discipline_id=discipline.id, discipline_name=discipline.name,
                                assessment_type=discipline.assessment_type, responsible_teacher_id=r.responsible_teacher_id,
                                teacher_name=name, created_by=r.created_by, date=r.date, time_slot=slot,
                                aud_number=r.aud_number, projected_count=r.projected_count, registered_count=count,
                                status=r.status, groups=groups.get(discipline.id, []), **permissions(r, discipline, name, slot, count))
            for r, discipline, name, slot, count in rows]


@router.get('/retakes', response_model=list[AdminCalendarRetake])
def calendar(discipline_id: int | None = Query(default=None, gt=0),
             teacher_id: int | None = Query(default=None, gt=0),
             group_id: int | None = Query(default=None, gt=0),
             date_from: date | None = None, date_to: date | None = None,
             db: Session = Depends(get_db)):
    if date_from and date_to and date_from > date_to:
        raise HTTPException(422, 'Start date must not be after end date')
    stmt = calendar_query().where(DayRetake.status == RetakeStatus.scheduled)
    if discipline_id is not None:
        stmt = stmt.where(DayRetake.discipline_id == discipline_id)
    if teacher_id is not None:
        stmt = stmt.where(DayRetake.responsible_teacher_id == teacher_id)
    if group_id is not None:
        group_disciplines = (select(StudentDebt.discipline_id).join(Student, Student.id == StudentDebt.student_id)
                             .where(Student.group_id == group_id))
        stmt = stmt.where(DayRetake.discipline_id.in_(group_disciplines))
    if date_from is not None:
        stmt = stmt.where(DayRetake.date >= date_from)
    if date_to is not None:
        stmt = stmt.where(DayRetake.date <= date_to)
    rows = db.execute(stmt.order_by(DayRetake.date, TimeSlot.start_time, DayRetake.id)).all()
    return calendar_items(db, rows)


@router.get('/retakes/export.xlsx')
def export_retakes(db: Session = Depends(get_db)):
    rows = db.execute(calendar_query().where(DayRetake.status == RetakeStatus.scheduled)
                      .order_by(Discipline.name, Discipline.id, DayRetake.date, TimeSlot.start_time, DayRetake.id)).all()
    workbook = Workbook()
    sheet = workbook.active
    sheet.title = 'ИП'
    sheet.append(['Институт', 'Кафедра', 'Дисциплина', 'Группы', 'Форма контроля',
                  'Дата', 'Время с', 'Время по', 'Аудитория'])
    for cell in sheet[1]:
        cell.font = Font(bold=True)
    labels = {'exam': 'Экзамен', 'credit': 'Зачет', 'coursework': 'Курсовая работа'}
    for item in calendar_items(db, rows):
        if item.elapsed:
            continue
        values = ['ИРИП', 'Кафедра индустриального программирования', item.discipline_name,
                  ', '.join(group.name for group in item.groups), labels[item.assessment_type],
                  item.date, item.time_slot.start_time, item.time_slot.end_time, item.aud_number]
        sheet.append(values)
        for cell, value in zip(sheet[sheet.max_row], values):
            if isinstance(value, str):
                cell.data_type = 's'
        sheet.cell(sheet.max_row, 6).number_format = 'DD.MM.YYYY'
        sheet.cell(sheet.max_row, 7).number_format = 'HH:MM'
        sheet.cell(sheet.max_row, 8).number_format = 'HH:MM'
    for column, width in zip('ABCDEFGHI', (14, 40, 45, 30, 20, 14, 12, 12, 18)):
        sheet.column_dimensions[column].width = width
    sheet.freeze_panes = 'A2'
    sheet.auto_filter.ref = sheet.dimensions
    output = BytesIO()
    workbook.save(output)
    return Response(content=output.getvalue(),
                    media_type='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
                    headers={'Content-Disposition': 'attachment; filename="retakes.xlsx"'})


@router.get('/retakes/{retake_id}', response_model=AdminCalendarRetake)
def calendar_retake_detail(retake_id: int, db: Session = Depends(get_db)):
    row = db.execute(calendar_query().where(DayRetake.id == retake_id)).one_or_none()
    if row is None:
        raise HTTPException(404, 'Retake not found')
    return calendar_items(db, [row])[0]


@router.get('/retakes/{retake_id}/participants', response_model=list[ParticipantRead])
def participants(retake_id: int, db: Session = Depends(get_db)):
    return teacher_api.participants(retake_id, responsible_teacher(db, retake_id), db)


@router.post('/retakes', response_model=AdminRetakeResult, status_code=201)
def create_retake(data: AdminRetakeCreate, user: User = Depends(require_admin), db: Session = Depends(get_db)):
    teacher = db.get(Teacher, data.responsible_teacher_id)
    if teacher is None:
        raise HTTPException(404, 'Teacher not found')
    fields = data.model_dump(exclude={'responsible_teacher_id'})
    return teacher_api.create_retake_for_teacher(db, RetakeCreate(**fields), teacher, user.id)


@router.patch('/retakes/{retake_id}', response_model=AdminRetakeResult)
def edit_retake(retake_id: int, data: RetakeUpdate, user: User = Depends(require_admin), db: Session = Depends(get_db)):
    return teacher_api.edit_retake_for_actor(retake_id, data, responsible_teacher(db, retake_id), db, user.id)


@router.delete('/retakes/{retake_id}', status_code=204)
def cancel_retake(retake_id: int, user: User = Depends(require_admin), db: Session = Depends(get_db)):
    return teacher_api.cancel_retake_for_actor(retake_id, responsible_teacher(db, retake_id), db, user.id)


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
    booked = select(Registration.student_debt_id).where(
        Registration.status == RegistrationStatus.active
    )
    booked_count = db.scalar(select(func.count(StudentDebt.id)).where(StudentDebt.id.in_(booked)))
    unbooked_count = db.scalar(select(func.count(StudentDebt.id)).where(StudentDebt.id.not_in(booked), StudentDebt.current_points >= 10))
    blocked_count = db.scalar(select(func.count(StudentDebt.id)).where(StudentDebt.id.not_in(booked), StudentDebt.current_points < 10))
    statistics = AdminStatistics(booked_debts=booked_count, unbooked_debts=unbooked_count, blocked_debts=blocked_count,total_disciplines=len(cards), scheduled_disciplines=scheduled,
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
                                 semesters=sorted({(semester.course - 1) * 2 + semester.semester for semester in db.scalars(select(Semester).where(Semester.id.in_({debt.semester_id for debt in debts}))) }),
                                 sdo_url=discipline.sdo_url, debts=debts, retakes=retakes)
