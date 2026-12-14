from datetime import datetime
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select, func, update
from sqlalchemy.orm import Session

from app.api.dependencies import require_student
from app.core.database import get_db
from app.models import (User, Student, StudentGroup, StudentDebt, Discipline, Semester,
                        Registration, DayRetake, TimeSlot, Teacher, ScheduleLesson, Notification)
from app.models.enums import RegistrationStatus, RetakeStatus
from app.schemas.student import StudentProfile, DebtRead, StudentStatistics, RetakeRead
from app.schemas.notification import NotificationRead

router = APIRouter(prefix='/student', tags=['student'])


def moscow_now():
    return datetime.now(ZoneInfo('Europe/Moscow'))


def student_profile(user: User = Depends(require_student), db: Session = Depends(get_db)) -> Student:
    student = db.scalar(select(Student).where(Student.user_id == user.id))
    if student is None:
        raise HTTPException(403, 'Student profile missing')
    return student


@router.get('/notifications', response_model=list[NotificationRead])
def notifications(unread_only: bool = False, student: Student = Depends(student_profile), db: Session = Depends(get_db)):
    stmt = select(Notification).where(Notification.user_id == student.user_id)
    if unread_only:
        stmt = stmt.where(Notification.is_read.is_(False))
    return db.scalars(stmt.order_by(Notification.created_at.desc(), Notification.id.desc())).all()


@router.patch('/notifications/{notification_id}/read', response_model=NotificationRead)
def mark_notification_read(notification_id: int, student: Student = Depends(student_profile), db: Session = Depends(get_db)):
    notification = db.scalar(select(Notification).where(Notification.id == notification_id,
                             Notification.user_id == student.user_id))
    if notification is None:
        raise HTTPException(404, 'Notification not found')
    notification.is_read = True
    db.commit()
    return notification


@router.post('/notifications/read-all')
def mark_all_notifications_read(student: Student = Depends(student_profile), db: Session = Depends(get_db)):
    result = db.execute(update(Notification).where(Notification.user_id == student.user_id,
                        Notification.is_read.is_(False)).values(is_read=True))
    db.commit()
    return {'updated_count': result.rowcount}


def upcoming(now):
    # A session already in progress is still current until its end.
    return (DayRetake.date > now.date()) | ((DayRetake.date == now.date()) & (TimeSlot.end_time > now.time()))


def debt_rows(db, student_id, now, debt_id=None):
    active = (select(Registration.student_debt_id, Registration.id.label('registration_id'))
              .join(DayRetake, DayRetake.id == Registration.day_retake_id)
              .join(TimeSlot, TimeSlot.id == DayRetake.time_slot_id)
              .where(Registration.status == RegistrationStatus.active,
                     DayRetake.status == RetakeStatus.scheduled, upcoming(now)).subquery())
    stmt = (select(StudentDebt, Discipline, Semester, active.c.registration_id)
            .join(Discipline, Discipline.id == StudentDebt.discipline_id)
            .join(Semester, Semester.id == StudentDebt.semester_id)
            .outerjoin(active, active.c.student_debt_id == StudentDebt.id)
            .where(StudentDebt.student_id == student_id)
            .order_by(StudentDebt.deadline, StudentDebt.id))
    if debt_id is not None:
        stmt = stmt.where(StudentDebt.id == debt_id)
    return db.execute(stmt).all()


def debt_read(row, now):
    debt, discipline, semester, registration_id = row
    return DebtRead(id=debt.id, discipline_id=discipline.id, discipline_name=discipline.name,
                    assessment_type=discipline.assessment_type, sdo_url=discipline.sdo_url, semester_id=semester.id,
                    academic_year=semester.academic_year, course=semester.course, semester=semester.semester,
                    current_points=debt.current_points, deadline=debt.deadline,
                    eligible=debt.current_points >= 10, expired=debt.deadline < now.date(),
                    active_registration_id=registration_id)


def owned_debt(db, student_id, debt_id, now):
    rows = debt_rows(db, student_id, now, debt_id)
    if not rows:
        raise HTTPException(404, 'Debt not found')
    return rows[0]


@router.get('/profile', response_model=StudentProfile)
def profile(student: Student = Depends(student_profile), user: User = Depends(require_student),
            db: Session = Depends(get_db)):
    group = db.get(StudentGroup, student.group_id)
    return StudentProfile(id=student.id, user_id=user.id, full_name=user.full_name,
                          email=user.email, group_id=group.id, group_name=group.name)


@router.get('/debts', response_model=list[DebtRead])
def debts(student: Student = Depends(student_profile), db: Session = Depends(get_db)):
    now = moscow_now()
    return [debt_read(row, now) for row in debt_rows(db, student.id, now)]


@router.get('/debts/{debt_id}', response_model=DebtRead)
def debt_detail(debt_id: int, student: Student = Depends(student_profile), db: Session = Depends(get_db)):
    now = moscow_now()
    return debt_read(owned_debt(db, student.id, debt_id, now), now)


@router.get('/statistics', response_model=StudentStatistics)
def statistics(student: Student = Depends(student_profile), db: Session = Depends(get_db)):
    now = moscow_now()
    items = [debt_read(row, now) for row in debt_rows(db, student.id, now)]
    eligible = sum(item.eligible for item in items)
    registered = sum(item.active_registration_id is not None for item in items)
    retakes = db.scalar(select(func.count(func.distinct(Registration.day_retake_id)))
                       .join(StudentDebt, StudentDebt.id == Registration.student_debt_id)
                       .join(DayRetake, DayRetake.id == Registration.day_retake_id)
                       .join(TimeSlot, TimeSlot.id == DayRetake.time_slot_id)
                       .where(StudentDebt.student_id == student.id, Registration.status == RegistrationStatus.active,
                              DayRetake.status == RetakeStatus.scheduled, upcoming(now)))
    return StudentStatistics(total_debts=len(items), eligible_debts=eligible, ineligible_debts=len(items)-eligible,
                             registered_debts=registered, unregistered_debts=len(items)-registered,
                             upcoming_retakes=retakes, expired_debts=sum(item.expired for item in items),
                             nearest_deadline=min((item.deadline for item in items if not item.expired), default=None))


def retake_query(group_id):
    counts = (select(Registration.day_retake_id, func.count().label('n'))
              .where(Registration.status == RegistrationStatus.active)
              .group_by(Registration.day_retake_id).subquery())
    return (select(DayRetake, Discipline, User.full_name, TimeSlot, func.coalesce(counts.c.n, 0), ScheduleLesson.lesson_type)
            .join(Discipline, Discipline.id == DayRetake.discipline_id)
            .join(Teacher, Teacher.id == DayRetake.responsible_teacher_id)
            .join(User, User.id == Teacher.user_id)
            .join(TimeSlot, TimeSlot.id == DayRetake.time_slot_id)
            .outerjoin(counts, counts.c.day_retake_id == DayRetake.id)
            .outerjoin(ScheduleLesson, (ScheduleLesson.group_id == group_id) &
                       (ScheduleLesson.date == DayRetake.date) & (ScheduleLesson.time_slot_id == DayRetake.time_slot_id)))


def retake_read(row, now):
    retake, discipline, teacher_name, slot, count, conflict = row
    elapsed = datetime.combine(retake.date, slot.end_time) <= now.replace(tzinfo=None)
    return RetakeRead(id=retake.id, discipline_id=discipline.id, discipline_name=discipline.name,
                      responsible_teacher_id=retake.responsible_teacher_id, teacher_name=teacher_name,
                      date=retake.date, time_slot=slot, aud_number=retake.aud_number,
                      projected_count=retake.projected_count, registered_count=count,
                      load_warning=count >= retake.projected_count, lesson_conflict=conflict,
                      status=retake.status, elapsed=elapsed)


@router.get('/debts/{debt_id}/retakes', response_model=list[RetakeRead])
def available_retakes(debt_id: int, student: Student = Depends(student_profile), db: Session = Depends(get_db)):
    now = moscow_now()
    debt = owned_debt(db, student.id, debt_id, now)[0]
    if debt.current_points < 10 or debt.deadline < now.date():
        return []
    stmt = (retake_query(student.group_id).where(DayRetake.discipline_id == debt.discipline_id,
            DayRetake.status == RetakeStatus.scheduled, DayRetake.date <= debt.deadline, upcoming(now))
            .order_by(DayRetake.date, TimeSlot.para_number, DayRetake.id))
    return [retake_read(row, now) for row in db.execute(stmt)]


@router.get('/retakes/{retake_id}', response_model=RetakeRead)
def retake_detail(retake_id: int, student: Student = Depends(student_profile), db: Session = Depends(get_db)):
    relevant = select(StudentDebt.discipline_id).where(StudentDebt.student_id == student.id)
    row = db.execute(retake_query(student.group_id).where(DayRetake.id == retake_id,
                     DayRetake.discipline_id.in_(relevant))).one_or_none()
    if row is None:
        raise HTTPException(404, 'Retake not found')
    return retake_read(row, moscow_now())
