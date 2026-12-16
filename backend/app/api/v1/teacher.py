from datetime import datetime, timedelta
from zoneinfo import ZoneInfo
from fastapi import APIRouter, Depends, HTTPException, Response
from sqlalchemy import select, func, update
from sqlalchemy.orm import Session
from sqlalchemy.exc import DBAPIError
from sqlalchemy.orm import aliased
from app.api.dependencies import require_teacher
from app.api.v1.registrations import effective_status
from app.core.database import get_db
from app.models import (Teacher, User, ControlledDiscipline, Discipline, StudentDebt, Student, Notification,
                        StudentGroup, Semester, Registration, DayRetake, TimeSlot, ScheduleLesson, SchedulePeriod)
from app.models.enums import AssessmentType, RegistrationStatus, RetakeStatus, LessonType
from app.schemas.teacher import (TeacherProfile, DisciplineRead, DebtorRead, DisciplineStatistics,
                                 RetakeCreate, RetakeUpdate, TeacherRetakeRead, ParticipantRead, ReplacementTeacher)
from app.schemas.schedule_period import SchedulePeriodRead
from app.notifications import notify_debtors, notify_registered_students, notify_teachers, retake_snapshot
from app.schemas.notification import NotificationRead
from app.services.retake_rules import RetakeSlot, compatible

router = APIRouter(prefix='/teacher', tags=['teacher'])

def now_moscow():
    return datetime.now(ZoneInfo('Europe/Moscow'))

def teacher_profile(user: User = Depends(require_teacher), db: Session = Depends(get_db)):
    teacher = db.scalar(select(Teacher).where(Teacher.user_id == user.id))
    if teacher is None:
        raise HTTPException(403, 'Teacher profile missing')
    return teacher

def controlled(teacher):
    return select(ControlledDiscipline.discipline_id).where(ControlledDiscipline.teacher_id == teacher.id)

def check_discipline(db, teacher, discipline_id):
    if db.scalar(controlled(teacher).where(ControlledDiscipline.discipline_id == discipline_id)) is None:
        raise HTTPException(404, 'Discipline not found')

def upcoming(now):
    return (DayRetake.date > now.date()) | ((DayRetake.date == now.date()) & (TimeSlot.end_time > now.time()))

@router.get('/profile', response_model=TeacherProfile)
def profile(teacher: Teacher = Depends(teacher_profile), user: User = Depends(require_teacher)):
    return TeacherProfile(id=teacher.id, user_id=user.id, full_name=user.full_name, email=user.email)


@router.get('/notifications', response_model=list[NotificationRead])
def notifications(unread_only: bool = False, teacher: Teacher = Depends(teacher_profile), db: Session = Depends(get_db)):
    stmt = select(Notification).where(Notification.user_id == teacher.user_id)
    if unread_only:
        stmt = stmt.where(Notification.is_read.is_(False))
    return db.scalars(stmt.order_by(Notification.created_at.desc(), Notification.id.desc())).all()


@router.patch('/notifications/{notification_id}/read', response_model=NotificationRead)
def mark_notification_read(notification_id: int, teacher: Teacher = Depends(teacher_profile), db: Session = Depends(get_db)):
    notification = db.scalar(select(Notification).where(Notification.id == notification_id,
                             Notification.user_id == teacher.user_id))
    if notification is None:
        raise HTTPException(404, 'Notification not found')
    notification.is_read = True
    db.commit()
    return notification


@router.post('/notifications/read-all')
def mark_all_notifications_read(teacher: Teacher = Depends(teacher_profile), db: Session = Depends(get_db)):
    result = db.execute(update(Notification).where(Notification.user_id == teacher.user_id,
                        Notification.is_read.is_(False)).values(is_read=True))
    db.commit()
    return {'updated_count': result.rowcount}


@router.get('/schedule-period', response_model=SchedulePeriodRead)
def schedule_period(teacher: Teacher = Depends(teacher_profile), db: Session = Depends(get_db)):
    period = db.get(SchedulePeriod, 1)
    return period if period else SchedulePeriodRead(start_date=None, end_date=None)

@router.get('/disciplines', response_model=list[DisciplineRead])
def disciplines(teacher: Teacher = Depends(teacher_profile), db: Session = Depends(get_db)):
    counts = select(StudentDebt.discipline_id, func.count(func.distinct(StudentDebt.student_id)).label('n')).group_by(StudentDebt.discipline_id).subquery()
    registrations = (select(Registration.day_retake_id, func.count(Registration.id).label('n'))
                     .where(Registration.status == RegistrationStatus.active)
                     .group_by(Registration.day_retake_id).subquery())
    retakes = (select(DayRetake.discipline_id, func.count(DayRetake.id).label('n'),
                      func.sum(DayRetake.projected_count).label('projected'),
                      func.sum(func.coalesce(registrations.c.n, 0)).label('registered'))
               .join(TimeSlot, TimeSlot.id == DayRetake.time_slot_id)
               .outerjoin(registrations, registrations.c.day_retake_id == DayRetake.id)
               .where(DayRetake.status == RetakeStatus.scheduled, upcoming(now_moscow()))
               .group_by(DayRetake.discipline_id).subquery())
    rows = db.execute(select(Discipline, func.coalesce(counts.c.n, 0), func.coalesce(retakes.c.n, 0),
                             func.coalesce(retakes.c.registered, 0), func.coalesce(retakes.c.projected, 0))
                      .outerjoin(counts, counts.c.discipline_id == Discipline.id)
                      .outerjoin(retakes, retakes.c.discipline_id == Discipline.id)
                      .where(Discipline.id.in_(controlled(teacher))).order_by(Discipline.name, Discipline.id))
    group_rows = db.execute(select(StudentDebt.discipline_id, StudentGroup.name)
                            .join(Student, Student.id == StudentDebt.student_id)
                            .join(StudentGroup, StudentGroup.id == Student.group_id)
                            .where(StudentDebt.discipline_id.in_(controlled(teacher)))
                            .distinct().order_by(StudentGroup.name))
    groups = {}
    for discipline_id, name in group_rows:
        groups.setdefault(discipline_id, []).append(name)
    return [DisciplineRead(id=d.id, name=d.name, assessment_type=d.assessment_type, sdo_url=d.sdo_url, debtors_count=n,
                           groups=groups.get(d.id, []), upcoming_retakes=upcoming_count,
                           registered_count=registered, projected_count=projected)
            for d, n, upcoming_count, registered, projected in rows]

def debtor_rows(db, discipline_id, now):
    active = (select(Registration.student_debt_id).join(DayRetake, DayRetake.id == Registration.day_retake_id)
              .join(TimeSlot, TimeSlot.id == DayRetake.time_slot_id).where(Registration.status == RegistrationStatus.active,
              DayRetake.status == RetakeStatus.scheduled, upcoming(now)).distinct().subquery())
    stmt = (select(StudentDebt, User.full_name, StudentGroup.name, Semester, active.c.student_debt_id)
            .join(Student, Student.id == StudentDebt.student_id).join(User, User.id == Student.user_id)
            .join(StudentGroup, StudentGroup.id == Student.group_id).join(Semester, Semester.id == StudentDebt.semester_id)
            .outerjoin(active, active.c.student_debt_id == StudentDebt.id).where(StudentDebt.discipline_id == discipline_id)
            .order_by(User.full_name, StudentDebt.id))
    return [DebtorRead(debt_id=d.id, student_id=d.student_id, full_name=name, group_name=group,
                       semester_id=s.id, academic_year=s.academic_year, course=s.course, semester=s.semester,
                       current_points=d.current_points, deadline=d.deadline, eligible=d.current_points >= 10,
                       expired=d.deadline < now.date(), registered=reg is not None) for d,name,group,s,reg in db.execute(stmt)]

@router.get('/disciplines/{discipline_id}/debtors', response_model=list[DebtorRead])
def debtors(discipline_id: int, teacher: Teacher = Depends(teacher_profile), db: Session = Depends(get_db)):
    check_discipline(db, teacher, discipline_id)
    return debtor_rows(db, discipline_id, now_moscow())

@router.get('/disciplines/{discipline_id}/statistics', response_model=DisciplineStatistics)
def statistics(discipline_id: int, teacher: Teacher = Depends(teacher_profile), db: Session = Depends(get_db)):
    check_discipline(db, teacher, discipline_id)
    now = now_moscow()
    rows = debtor_rows(db, discipline_id, now)
    count = db.scalar(select(func.count(DayRetake.id)).join(TimeSlot, TimeSlot.id == DayRetake.time_slot_id).where(
        DayRetake.discipline_id == discipline_id, DayRetake.status == RetakeStatus.scheduled, upcoming(now)))
    return DisciplineStatistics(total_debts=len(rows), total_debtors=len({r.student_id for r in rows}),
        eligible_debts=sum(r.eligible for r in rows), ineligible_debts=sum(not r.eligible for r in rows),
        unregistered_debts=sum(not r.registered for r in rows), expired_debts=sum(r.expired for r in rows),
        registered_debts=sum(r.registered for r in rows), upcoming_retakes=count)

@router.get('/disciplines/{discipline_id}/teachers', response_model=list[ReplacementTeacher])
def replacement_teachers(discipline_id: int, teacher: Teacher = Depends(teacher_profile), db: Session = Depends(get_db)):
    check_discipline(db, teacher, discipline_id)
    rows = db.execute(select(Teacher.id, User.full_name).join(User, User.id == Teacher.user_id)
        .join(ControlledDiscipline, ControlledDiscipline.teacher_id == Teacher.id)
        .where(ControlledDiscipline.discipline_id == discipline_id).order_by(User.full_name, Teacher.id))
    return [ReplacementTeacher(id=i, full_name=name) for i, name in rows]

def retake_query(teacher):
    counts = select(Registration.day_retake_id, func.count().label('n')).where(Registration.status == RegistrationStatus.active).group_by(Registration.day_retake_id).subquery()
    stmt = (select(DayRetake, Discipline.name, User.full_name, TimeSlot, func.coalesce(counts.c.n, 0))
            .join(Discipline, Discipline.id == DayRetake.discipline_id).join(Teacher, Teacher.id == DayRetake.responsible_teacher_id)
            .join(User, User.id == Teacher.user_id).join(TimeSlot, TimeSlot.id == DayRetake.time_slot_id)
            .outerjoin(counts, counts.c.day_retake_id == DayRetake.id))
    return stmt if teacher is None else stmt.where(DayRetake.discipline_id.in_(controlled(teacher)))

def read_retake(row, teacher, now):
    r, discipline, name, slot, count = row
    elapsed = datetime.combine(r.date, slot.end_time) <= now.replace(tzinfo=None)
    start = datetime.combine(r.date, slot.start_time, tzinfo=ZoneInfo('Europe/Moscow'))
    deadline = start - timedelta(hours=24)
    owns = (teacher is None or r.responsible_teacher_id == teacher.id) and r.status == RetakeStatus.scheduled
    can_edit = owns and now <= deadline
    return TeacherRetakeRead(id=r.id, discipline_id=r.discipline_id, discipline_name=discipline,
        responsible_teacher_id=r.responsible_teacher_id, teacher_name=name, created_by=r.created_by,
        date=r.date, time_slot=slot, aud_number=r.aud_number, projected_count=r.projected_count,
        registered_count=count, load_warning=count >= r.projected_count, status=r.status, elapsed=elapsed,
        can_edit=can_edit, can_cancel=can_edit, can_replace_teacher=owns and now < start, edit_deadline=deadline)

def detail(db, teacher, retake_id):
    row = db.execute(retake_query(teacher).where(DayRetake.id == retake_id)).one_or_none()
    if row is None:
        raise HTTPException(404, 'Retake not found')
    return read_retake(row, teacher, now_moscow())

@router.get('/retakes', response_model=list[TeacherRetakeRead])
def retakes(teacher: Teacher = Depends(teacher_profile), db: Session = Depends(get_db)):
    now = now_moscow()
    return [read_retake(row, teacher, now) for row in db.execute(retake_query(teacher).order_by(DayRetake.date, TimeSlot.para_number, DayRetake.id))]

@router.get('/retakes/{retake_id}', response_model=TeacherRetakeRead)
def retake_detail(retake_id: int, teacher: Teacher = Depends(teacher_profile), db: Session = Depends(get_db)):
    return detail(db, teacher, retake_id)

def validate_slot(db, teacher, day, slot_id, exclude=None, *, advance=True):
    slot = db.get(TimeSlot, slot_id)
    if slot is None:
        raise HTTPException(422, 'Time slot not found')
    if datetime.combine(day, slot.start_time) <= now_moscow().replace(tzinfo=None):
        raise HTTPException(409, 'Retake must start in the future')
    if advance and datetime.combine(day, slot.start_time, tzinfo=ZoneInfo('Europe/Moscow')) - now_moscow() < timedelta(hours=24):
        raise HTTPException(409, 'At least 24 hours required')
    stmt = select(DayRetake.id).where(DayRetake.responsible_teacher_id == teacher.id, DayRetake.date == day,
        DayRetake.time_slot_id == slot_id, DayRetake.status == RetakeStatus.scheduled)
    if exclude is not None:
        stmt = stmt.where(DayRetake.id != exclude)
    if db.scalar(stmt) is not None:
        raise HTTPException(409, 'Teacher already has a retake in this slot')
    if db.scalar(select(ScheduleLesson.id).where(ScheduleLesson.teacher_id == teacher.id, ScheduleLesson.date == day,
                                               ScheduleLesson.time_slot_id == slot_id, ScheduleLesson.lesson_type == LessonType.lecture)) is not None:
        raise HTTPException(409, 'Teacher has a lecture in this slot')

def lock_teacher(db, teacher):
    db.execute(select(Teacher.id).where(Teacher.id == teacher.id).with_for_update()).scalar_one()

def editable(db, teacher, retake_id, *, replacement_only=False, target_id=None):
    stmt = select(DayRetake).where(DayRetake.id == retake_id)
    if teacher is not None:
        stmt = stmt.where(DayRetake.discipline_id.in_(controlled(teacher)))
    # Lock teachers in ID order first. A replacement can commit before we lock the retake.
    for _ in range(2):
        owner_id = teacher.id if teacher is not None else db.scalar(
            select(DayRetake.responsible_teacher_id).where(DayRetake.id == retake_id))
        if owner_id is None:
            raise HTTPException(404, 'Retake not found')
        ids = {owner_id, target_id or owner_id}
        db.execute(select(Teacher.id).where(Teacher.id.in_(ids)).order_by(Teacher.id).with_for_update()).all()
        r = db.scalar(stmt.with_for_update().execution_options(populate_existing=True))
        if r is None:
            raise HTTPException(404, 'Retake not found')
        if r.responsible_teacher_id == owner_id:
            break
        if teacher is not None:
            raise HTTPException(403, 'Only responsible teacher can edit')
        db.rollback()
    else:
        raise HTTPException(409, 'Responsible teacher changed; retry the request')
    slot = db.get(TimeSlot, r.time_slot_id)
    if r.status != RetakeStatus.scheduled or datetime.combine(r.date, slot.start_time) <= now_moscow().replace(tzinfo=None):
        raise HTTPException(409, 'Retake cannot be changed')
    if not replacement_only and datetime.combine(r.date, slot.start_time, tzinfo=ZoneInfo('Europe/Moscow')) - now_moscow() < timedelta(hours=24):
        raise HTTPException(409, 'At least 24 hours required')
    return r


def validate_student_daily_limits(db, retake, new_date, new_slot):
    student_ids = (select(StudentDebt.student_id)
                   .join(Registration, Registration.student_debt_id == StudentDebt.id)
                   .where(Registration.day_retake_id == retake.id,
                          Registration.status == RegistrationStatus.active))
    try:
        db.execute(select(Student.id).where(Student.id.in_(student_ids)).order_by(Student.id)
                   .with_for_update(nowait=True)).all()
    except DBAPIError as exc:
        if getattr(exc.orig, 'sqlstate', None) == '55P03':
            db.rollback()
            raise HTTPException(409, 'Student registrations are being updated; retry') from exc
        raise

    other_debt = aliased(StudentDebt)
    other_registration = aliased(Registration)
    other_retake = aliased(DayRetake)
    other_discipline = aliased(Discipline)
    rows = db.execute(
        select(other_debt.student_id, other_discipline.assessment_type, other_retake.time_slot_id)
        .select_from(other_registration)
        .join(other_debt, other_debt.id == other_registration.student_debt_id)
        .join(other_retake, other_retake.id == other_registration.day_retake_id)
        .join(other_discipline, other_discipline.id == other_retake.discipline_id)
        .where(other_debt.student_id.in_(student_ids), other_retake.date == new_date,
               other_retake.id != retake.id, other_retake.status == RetakeStatus.scheduled,
               other_registration.status.in_([RegistrationStatus.active, RegistrationStatus.archived]))
    ).all()
    moving_kind = db.get(Discipline, retake.discipline_id).assessment_type
    schedules = {}
    for student_id, kind, slot_id in rows:
        schedules.setdefault(student_id, []).append(RetakeSlot(new_date, slot_id, kind != AssessmentType.credit))
    candidate = RetakeSlot(new_date, new_slot, moving_kind != AssessmentType.credit)
    for schedule in schedules.values():
        if not compatible(candidate, schedule):
            raise HTTPException(409, 'Daily retake limit exceeded for a registered student')

@router.post('/retakes', response_model=TeacherRetakeRead, status_code=201)
def create_retake(data: RetakeCreate, teacher: Teacher = Depends(teacher_profile), db: Session = Depends(get_db)):
    period = db.scalar(select(SchedulePeriod).where(SchedulePeriod.id == 1).with_for_update())
    today = now_moscow().date()
    if period is None or period.start_date is None or not period.start_date <= today <= period.end_date:
        raise HTTPException(409, 'Schedule formation period is not active')
    return create_retake_for_teacher(db, data, teacher, teacher.user_id)


def create_retake_for_teacher(db, data, teacher, created_by):
    lock_teacher(db, teacher)
    check_discipline(db, teacher, data.discipline_id)
    validate_slot(db, teacher, data.date, data.time_slot_id)
    r = DayRetake(**data.model_dump(), responsible_teacher_id=teacher.id, created_by=created_by, status=RetakeStatus.scheduled)
    db.add(r)
    db.flush()
    notify_debtors(db, r)
    notify_teachers(db, r, 'retake_created', None, retake_snapshot(db, r), [teacher.id], created_by)
    result = detail(db, teacher, r.id)
    db.commit()
    return result

@router.patch('/retakes/{retake_id}', response_model=TeacherRetakeRead)
def edit_retake(retake_id: int, data: RetakeUpdate, teacher: Teacher = Depends(teacher_profile), db: Session = Depends(get_db)):
    return edit_retake_for_actor(retake_id, data, teacher, db, teacher.user_id)


def edit_retake_for_actor(retake_id, data, teacher, db, actor_id):
    changes = data.model_dump(exclude_unset=True)
    if not changes or any(v is None for v in changes.values()):
        raise HTTPException(422, 'Provide non-null fields to update')
    replacement_only = set(changes) == {'responsible_teacher_id'}
    r = editable(db, teacher, retake_id, replacement_only=replacement_only, target_id=changes.get('responsible_teacher_id'))
    target = db.get(Teacher, changes.get('responsible_teacher_id', r.responsible_teacher_id))
    if target is None:
        raise HTTPException(422, 'Replacement teacher not found')
    if target.id != r.responsible_teacher_id:
        check_discipline(db, target, r.discipline_id)
    day = changes.get('date', r.date)
    slot = changes.get('time_slot_id', r.time_slot_id)
    validate_slot(db, target, day, slot, r.id, advance=not replacement_only)
    if day != r.date and db.scalar(select(Registration.id).join(StudentDebt, StudentDebt.id == Registration.student_debt_id).where(
        Registration.day_retake_id == r.id, Registration.status == RegistrationStatus.active, StudentDebt.deadline < day)) is not None:
        raise HTTPException(409, 'New date exceeds a registered student deadline')
    if day != r.date or slot != r.time_slot_id:
        validate_student_daily_limits(db, r, day, slot)
    before = retake_snapshot(db, r)
    for key, value in changes.items():
        setattr(r, key, value)
    after = retake_snapshot(db, r)
    if before != after:
        notify_registered_students(db, r, 'retake_changed', before, after)
        notify_teachers(db, r, 'retake_changed', before, after,
                        [before['responsible_teacher_id'], after['responsible_teacher_id']], actor_id)
    db.flush()
    result = detail(db, teacher, r.id)
    db.commit()
    return result

@router.delete('/retakes/{retake_id}', status_code=204)
def cancel_retake(retake_id: int, teacher: Teacher = Depends(teacher_profile), db: Session = Depends(get_db)):
    return cancel_retake_for_actor(retake_id, teacher, db, teacher.user_id)


def cancel_retake_for_actor(retake_id, teacher, db, actor_id):
    r = editable(db, teacher, retake_id)
    before = retake_snapshot(db, r)
    notify_registered_students(db, r, 'retake_cancelled', before, None)
    notify_teachers(db, r, 'retake_cancelled', before, None, [r.responsible_teacher_id], actor_id)
    r.status = RetakeStatus.cancelled
    db.execute(update(Registration).where(Registration.day_retake_id == r.id, Registration.status == RegistrationStatus.active).values(status=RegistrationStatus.cancelled))
    db.commit()
    return Response(status_code=204)

@router.get('/retakes/{retake_id}/participants', response_model=list[ParticipantRead])
def participants(retake_id: int, teacher: Teacher = Depends(teacher_profile), db: Session = Depends(get_db)):
    return read_participants(db, retake_id, teacher)


def read_participants(db, retake_id, teacher):
    stmt = select(DayRetake).where(DayRetake.id == retake_id)
    if teacher is not None:
        stmt = stmt.where(DayRetake.discipline_id.in_(controlled(teacher)))
    retake = db.scalar(stmt)
    if retake is None:
        raise HTTPException(404, 'Retake not found')
    now = now_moscow()
    slot = db.get(TimeSlot, retake.time_slot_id)
    stmt = (select(Registration, StudentDebt, User.full_name, StudentGroup.name).join(StudentDebt, StudentDebt.id == Registration.student_debt_id)
            .join(Student, Student.id == StudentDebt.student_id).join(User, User.id == Student.user_id)
            .join(StudentGroup, StudentGroup.id == Student.group_id).where(Registration.day_retake_id == retake_id)
            .order_by(User.full_name, Registration.id))
    return [ParticipantRead(registration_id=r.id, debt_id=d.id, student_id=d.student_id, full_name=name, group_name=group,
                            status=effective_status(db, r, retake, now, slot=slot))
            for r,d,name,group in db.execute(stmt)]
