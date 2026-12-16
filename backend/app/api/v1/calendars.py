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
    lectures = {}
    for lesson, discipline, slot, name, group in db.execute(lessons.order_by(ScheduleLesson.id)):
        conflicts[lesson.date, slot.id] = lesson.lesson_type
        group_info = AdminGroup(id=group.id, name=group.name)
        shared = pupil is None and lesson.lesson_type == LessonType.lecture
        key = (lesson.date, slot.id, discipline.id, lesson.aud_number)
        if shared and key in lectures:
            lectures[key].groups.append(group_info)
            continue
        event = CalendarEvent(id=lesson.id, event_type='lesson', lesson_type=lesson.lesson_type,
            discipline_id=discipline.id, discipline_name=discipline.name, date=lesson.date, time_slot=slot,
            teacher_id=lesson.teacher_id, teacher_name=name, aud_number=lesson.aud_number,
            groups=[group_info], status=RetakeStatus.scheduled,
            blocks_retake=shared)
        events.append(event)
        if shared:
            lectures[key] = event
    stmt = admin.calendar_query().where(DayRetake.date.between(date_from, date_to), DayRetake.status == RetakeStatus.scheduled)
    if pupil:
        stmt = (stmt.add_columns(Registration)
                .join(Registration, Registration.day_retake_id == DayRetake.id)
                .join(StudentDebt, StudentDebt.id == Registration.student_debt_id)
                .where(StudentDebt.student_id == pupil.id,
                       Registration.status.in_([RegistrationStatus.active, RegistrationStatus.archived])))
    else:
        stmt = stmt.where(DayRetake.responsible_teacher_id == teacher_id)
    rows = db.execute(stmt).all()
    groups = admin.discipline_groups(db, {row[0].discipline_id for row in rows})
    now = student.moscow_now()
    for row in rows:
        retake, discipline, name, slot, count = row[:5]
        reg = row[5] if pupil else None
        status = registrations.effective_status(db, reg, retake, now, slot=slot) if reg else None
        events.append(CalendarEvent(id=retake.id, event_type='retake', assessment_type=discipline.assessment_type,
            discipline_id=discipline.id, discipline_name=discipline.name, date=retake.date,
            time_slot=slot, teacher_id=retake.responsible_teacher_id, teacher_name=name,
            aud_number=retake.aud_number, groups=groups.get(discipline.id, []), status=retake.status,
            blocks_retake=True, registered_count=count, projected_count=retake.projected_count,
            student_debt_id=reg.student_debt_id if reg else None, registration_id=reg.id if reg else None,
            registration_status=status, lesson_conflict=conflicts.get((retake.date, slot.id)) if pupil else None))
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
