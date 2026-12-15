from datetime import date
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session
from app.api.dependencies import require_admin
from app.api.v1 import admin, student, teacher, registrations
from app.core.database import get_db
from app.models import (DayRetake, Discipline, Registration, ScheduleLesson, Student,
                        StudentDebt, StudentGroup, Teacher, TimeSlot, User)
from app.models.enums import LessonType, RegistrationStatus, RetakeStatus
from app.schemas.calendar import CalendarRead, CalendarEvent
from app.schemas.admin import AdminGroup

router = APIRouter()


def read_calendar(db, date_from, date_to, *, pupil=None, teacher_id=None):
    if date_from > date_to:
        raise HTTPException(422, 'Start date must not be after end date')
    lessons = (select(ScheduleLesson, Discipline, TimeSlot, User.full_name, StudentGroup)
               .join(Discipline, Discipline.id == ScheduleLesson.discipline_id)
               .join(TimeSlot, TimeSlot.id == ScheduleLesson.time_slot_id)
               .join(Teacher, Teacher.id == ScheduleLesson.teacher_id)
               .join(User, User.id == Teacher.user_id)
               .join(StudentGroup, StudentGroup.id == ScheduleLesson.group_id)
               .where(ScheduleLesson.date.between(date_from, date_to)))
    lessons = lessons.where(ScheduleLesson.group_id == pupil.group_id) if pupil else lessons.where(ScheduleLesson.teacher_id == teacher_id)
    events = []
    conflicts = {}
    for lesson, discipline, slot, name, group in db.execute(lessons):
        conflicts[lesson.date, slot.id] = lesson.lesson_type
        events.append(CalendarEvent(id=lesson.id, event_type='lesson', lesson_type=lesson.lesson_type,
            discipline_id=discipline.id, discipline_name=discipline.name, date=lesson.date, time_slot=slot,
            teacher_id=lesson.teacher_id, teacher_name=name, aud_number=lesson.aud_number,
            groups=[AdminGroup(id=group.id, name=group.name)], status=RetakeStatus.scheduled,
            blocks_retake=pupil is None and lesson.lesson_type == LessonType.lecture))
    stmt = admin.calendar_query().where(DayRetake.date.between(date_from, date_to), DayRetake.status == RetakeStatus.scheduled)
    regs = {}
    if pupil:
        for reg in db.scalars(select(Registration).join(StudentDebt, StudentDebt.id == Registration.student_debt_id)
            .join(DayRetake, DayRetake.id == Registration.day_retake_id)
            .where(StudentDebt.student_id == pupil.id, DayRetake.date.between(date_from, date_to),
                   Registration.status.in_([RegistrationStatus.active, RegistrationStatus.archived]))):
            regs.setdefault(reg.day_retake_id, []).append(reg)
        stmt = stmt.where(DayRetake.id.in_(regs))
    else:
        stmt = stmt.where(DayRetake.responsible_teacher_id == teacher_id)
    now = student.moscow_now()
    for item in admin.calendar_items(db, db.execute(stmt).all()):
        for reg in regs.get(item.id, [None]):
            status = registrations.effective_status(db, reg, db.get(DayRetake, item.id), now) if reg else None
            events.append(CalendarEvent(id=item.id, event_type='retake', assessment_type=item.assessment_type,
                discipline_id=item.discipline_id, discipline_name=item.discipline_name, date=item.date,
                time_slot=item.time_slot, teacher_id=item.responsible_teacher_id, teacher_name=item.teacher_name,
                aud_number=item.aud_number, groups=item.groups, status=item.status, blocks_retake=True,
                registered_count=item.registered_count, projected_count=item.projected_count,
                student_debt_id=reg.student_debt_id if reg else None, registration_id=reg.id if reg else None,
                registration_status=status, lesson_conflict=conflicts.get((item.date, item.time_slot.id)) if pupil else None))
    events.sort(key=lambda e: (e.date, e.time_slot.para_number, e.event_type, e.id, e.registration_id or 0))
    return CalendarRead(date_from=date_from, date_to=date_to, events=events)


@router.get('/student/calendar', response_model=CalendarRead, tags=['student'])
def student_calendar(date_from: date, date_to: date, pupil: Student = Depends(student.student_profile), db: Session = Depends(get_db)):
    return read_calendar(db, date_from, date_to, pupil=pupil)


@router.get('/teacher/calendar', response_model=CalendarRead, tags=['teacher'])
def teacher_calendar(date_from: date, date_to: date, profile: Teacher = Depends(teacher.teacher_profile), db: Session = Depends(get_db)):
    return read_calendar(db, date_from, date_to, teacher_id=profile.id)


@router.get('/admin/teachers/{teacher_id}/calendar', response_model=CalendarRead, tags=['admin'], dependencies=[Depends(require_admin)])
def admin_teacher_calendar(teacher_id: int, date_from: date, date_to: date, db: Session = Depends(get_db)):
    if db.get(Teacher, teacher_id) is None:
        raise HTTPException(404, 'Teacher not found')
    return read_calendar(db, date_from, date_to, teacher_id=teacher_id)
