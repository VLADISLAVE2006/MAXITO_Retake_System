from datetime import date
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.dependencies import require_admin
from app.api.v1 import admin, student, teacher
from app.core.database import get_db
from app.models import (DayRetake, Discipline, Registration, ScheduleLesson, Student, StudentDebt,
                        StudentGroup, Teacher, TimeSlot, User)
from app.models.enums import AssessmentType, LessonType, RegistrationStatus, RetakeStatus
from app.schemas.admin import AdminGroup
from app.schemas.time_slot import TimeSlotRead

router = APIRouter(tags=['calendar'])


class CalendarEvent(BaseModel):
    id: int
    event_type: Literal['lesson', 'retake']
    lesson_type: LessonType | None = None
    discipline_id: int
    discipline_name: str
    assessment_type: AssessmentType | None = None
    date: date
    time_slot: TimeSlotRead
    teacher_id: int
    teacher_name: str
    aud_number: str
    groups: list[AdminGroup]
    status: RetakeStatus
    blocks_retake: bool
    registered_count: int | None = None
    projected_count: int | None = None
    student_debt_id: int | None = None
    registration_id: int | None = None
    registration_status: RegistrationStatus | None = None
    lesson_conflict: LessonType | None = None


class CalendarRead(BaseModel):
    date_from: date
    date_to: date
    events: list[CalendarEvent]


def calendar_data(db, date_from, date_to, *, student_profile=None, teacher_id=None):
    if date_from > date_to:
        raise HTTPException(422, 'Start date must not be after end date')
    lesson_query = (select(ScheduleLesson, Discipline, User.full_name, TimeSlot, StudentGroup)
                    .join(Discipline, Discipline.id == ScheduleLesson.discipline_id)
                    .join(Teacher, Teacher.id == ScheduleLesson.teacher_id)
                    .join(User, User.id == Teacher.user_id)
                    .join(TimeSlot, TimeSlot.id == ScheduleLesson.time_slot_id)
                    .join(StudentGroup, StudentGroup.id == ScheduleLesson.group_id)
                    .where(ScheduleLesson.date.between(date_from, date_to)))
    if student_profile is not None:
        lesson_query = lesson_query.where(ScheduleLesson.group_id == student_profile.group_id)
    else:
        lesson_query = lesson_query.where(ScheduleLesson.teacher_id == teacher_id)
    lessons = db.execute(lesson_query).all()
    events = [CalendarEvent(id=lesson.id, event_type='lesson', lesson_type=lesson.lesson_type,
                            discipline_id=discipline.id, discipline_name=discipline.name,
                            date=lesson.date, time_slot=slot, teacher_id=lesson.teacher_id,
                            teacher_name=name, aud_number=lesson.aud_number,
                            groups=[AdminGroup(id=group.id, name=group.name)], status=RetakeStatus.scheduled,
                            blocks_retake=lesson.lesson_type == LessonType.lecture)
              for lesson, discipline, name, slot, group in lessons]
    stmt = admin.calendar_query().where(DayRetake.date.between(date_from, date_to),
                                        DayRetake.status == RetakeStatus.scheduled)
    registrations = {}
    if student_profile is not None:
        stmt = (stmt.join(Registration, Registration.day_retake_id == DayRetake.id)
                .join(StudentDebt, StudentDebt.id == Registration.student_debt_id)
                .where(StudentDebt.student_id == student_profile.id,
                       Registration.status == RegistrationStatus.active))
        for registration in db.scalars(
            select(Registration).join(StudentDebt, StudentDebt.id == Registration.student_debt_id)
            .where(StudentDebt.student_id == student_profile.id, Registration.status == RegistrationStatus.active)
        ):
            registrations.setdefault(registration.day_retake_id, []).append(registration)
    else:
        stmt = stmt.where(DayRetake.responsible_teacher_id == teacher_id)
    conflicts = {(lesson.date, lesson.time_slot_id): lesson.lesson_type for lesson, *_ in lessons}
    rows = db.execute(stmt).unique().all()
    for item in admin.calendar_items(db, rows):
        for registration in registrations.get(item.id, [None]):
            events.append(CalendarEvent(id=item.id, event_type='retake', discipline_id=item.discipline_id,
                                    discipline_name=item.discipline_name, assessment_type=item.assessment_type,
                                    date=item.date, time_slot=item.time_slot, teacher_id=item.responsible_teacher_id,
                                    teacher_name=item.teacher_name, aud_number=item.aud_number, groups=item.groups,
                                    status=item.status, blocks_retake=True, registered_count=item.registered_count,
                                    projected_count=item.projected_count,
                                    student_debt_id=registration.student_debt_id if registration else None,
                                    registration_id=registration.id if registration else None,
                                    registration_status=registration.status if registration else None,
                                        lesson_conflict=conflicts.get((item.date, item.time_slot.id)) if registration else None))
    events.sort(key=lambda event: (event.date, event.time_slot.start_time, event.event_type, event.id))
    return CalendarRead(date_from=date_from, date_to=date_to, events=events)


@router.get('/student/calendar', response_model=CalendarRead)
def student_calendar(date_from: date, date_to: date, profile: Student = Depends(student.student_profile),
                     db: Session = Depends(get_db)):
    return calendar_data(db, date_from, date_to, student_profile=profile)


@router.get('/teacher/calendar', response_model=CalendarRead)
def teacher_calendar(date_from: date, date_to: date, profile: Teacher = Depends(teacher.teacher_profile),
                     db: Session = Depends(get_db)):
    return calendar_data(db, date_from, date_to, teacher_id=profile.id)


@router.get('/admin/teachers/{teacher_id}/calendar', response_model=CalendarRead,
            dependencies=[Depends(require_admin)])
def admin_teacher_calendar(teacher_id: int, date_from: date, date_to: date, db: Session = Depends(get_db)):
    if db.get(Teacher, teacher_id) is None:
        raise HTTPException(404, 'Teacher not found')
    return calendar_data(db, date_from, date_to, teacher_id=teacher_id)
