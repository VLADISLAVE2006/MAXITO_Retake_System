from datetime import datetime
from fastapi import APIRouter, Depends, HTTPException, Response
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session
from app.core.database import get_db
from app.models import Student, StudentDebt, Registration, DayRetake, TimeSlot, Discipline
from app.models.enums import RegistrationStatus as RS, RetakeStatus, AssessmentType
from app.api.v1 import student as api
from app.schemas.registration import RegistrationCreate, RegistrationUpdate, RegistrationRead

from app.services.retake_rules import RetakeSlot, compatible

router = APIRouter(prefix='/student/registrations', tags=['student'])


def lock_student(db, student):
    # Serialize registration mutations across different debts of one student.
    db.execute(select(Student.id).where(Student.id == student.id).with_for_update()).scalar_one()


def validate_schedule(db, student, debt, target, exclude_id=None):
    stmt = (select(DayRetake.date, DayRetake.time_slot_id, Discipline.assessment_type)
            .select_from(Registration)
            .join(StudentDebt, StudentDebt.id == Registration.student_debt_id)
            .join(DayRetake, DayRetake.id == Registration.day_retake_id)
            .join(Discipline, Discipline.id == StudentDebt.discipline_id)
            .where(StudentDebt.student_id == student.id, Registration.status.in_([RS.active, RS.archived]),
                   DayRetake.status == RetakeStatus.scheduled, DayRetake.date == target.date))
    if exclude_id is not None:
        stmt = stmt.where(Registration.id != exclude_id)
    chosen = [RetakeSlot(day, slot, kind != AssessmentType.credit)
              for day, slot, kind in db.execute(stmt)]
    option = RetakeSlot(target.date, target.time_slot_id,
                        db.get(Discipline, debt.discipline_id).assessment_type != AssessmentType.credit)
    if not compatible(option, chosen):
        raise HTTPException(409, 'Retake schedule conflict: maximum two credits or one exam per day; no overlapping slots')


def lock_debt(db, student, debt_id):
    db.execute(select(Student.id).where(Student.id == student.id).with_for_update()).scalar_one()
    debt = db.scalar(select(StudentDebt).where(StudentDebt.id == debt_id,
                     StudentDebt.student_id == student.id).with_for_update())
    if debt is None:
        raise HTTPException(404, 'Debt not found')
    return debt


def lock_retakes(db, ids):
    return {r.id: r for r in db.scalars(select(DayRetake).where(DayRetake.id.in_(ids))
            .order_by(DayRetake.id).with_for_update()).all()}


def effective_status(db, reg, retake, now, *, slot=None):
    if reg.status != RS.active:
        return reg.status
    if retake.status == RetakeStatus.cancelled:
        return RS.cancelled
    if slot is None:
        slot = db.get(TimeSlot, retake.time_slot_id)
    if datetime.combine(retake.date, slot.end_time) <= now.replace(tzinfo=None):
        return RS.archived
    return RS.active


def read(db, student, reg, now, row=None):
    if row is None:
        row = db.execute(api.retake_query(student.group_id).where(DayRetake.id == reg.day_retake_id)).one()
    return RegistrationRead(id=reg.id, student_debt_id=reg.student_debt_id,
        day_retake_id=reg.day_retake_id, status=effective_status(db, reg, row[0], now, slot=row[3]),
        created_at=reg.created_at, updated_at=reg.updated_at, retake=api.retake_read(row, now))


def validate_target(db, debt, retake, now):
    if retake is None or retake.discipline_id != debt.discipline_id:
        raise HTTPException(404, 'Retake not found')
    slot = db.get(TimeSlot, retake.time_slot_id)
    if (debt.current_points < 10 or debt.deadline < now.date() or retake.date > debt.deadline
        or retake.status != RetakeStatus.scheduled
        or datetime.combine(retake.date, slot.end_time) <= now.replace(tzinfo=None)):
        raise HTTPException(409, 'Registration is not available')


def commit(db):
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(409, 'Registration conflict') from exc


def active_registration(db, debt):
    return db.scalar(select(Registration).where(Registration.student_debt_id == debt.id,
                     Registration.status == RS.active))


def owned_registration(db, student, registration_id):
    reg = db.scalar(select(Registration).join(StudentDebt, StudentDebt.id == Registration.student_debt_id)
                    .where(Registration.id == registration_id, StudentDebt.student_id == student.id))
    if reg is None:
        raise HTTPException(404, 'Registration not found')
    debt = lock_debt(db, student, reg.student_debt_id)
    return reg, debt


@router.get('', response_model=list[RegistrationRead])
def registrations(student: Student = Depends(api.student_profile), db: Session = Depends(get_db)):
    now = api.moscow_now()
    stmt = (api.retake_query(student.group_id).add_columns(Registration)
            .join(Registration, Registration.day_retake_id == DayRetake.id)
            .join(StudentDebt, StudentDebt.id == Registration.student_debt_id)
            .where(StudentDebt.student_id == student.id)
            .order_by(Registration.created_at.desc(), Registration.id.desc()))
    return [read(db, student, reg, now, row) for *row, reg in db.execute(stmt)]


@router.post('', response_model=RegistrationRead, status_code=201)
def create(data: RegistrationCreate, student: Student = Depends(api.student_profile), db: Session = Depends(get_db)):
    lock_student(db, student)
    debt = lock_debt(db, student, data.student_debt_id)
    old = active_registration(db, debt)
    targets = lock_retakes(db, [data.day_retake_id] + ([old.day_retake_id] if old else []))
    now = api.moscow_now()
    validate_target(db, debt, targets.get(data.day_retake_id), now)
    if old:
        db.refresh(old)
        status = effective_status(db, old, targets[old.day_retake_id], now)
        if status == RS.active:
            raise HTTPException(409, 'Debt already has an active registration')
        old.status = status
        db.flush()
    validate_schedule(db, student, debt, targets[data.day_retake_id])
    reg = Registration(student_debt_id=debt.id, day_retake_id=data.day_retake_id, status=RS.active)
    db.add(reg)
    commit(db)
    return read(db, student, reg, now)


@router.patch('/{registration_id}', response_model=RegistrationRead)
def transfer(registration_id: int, data: RegistrationUpdate, student: Student = Depends(api.student_profile), db: Session = Depends(get_db)):
    lock_student(db, student)
    old, debt = owned_registration(db, student, registration_id)
    targets = lock_retakes(db, [old.day_retake_id, data.day_retake_id])
    db.refresh(old)
    now = api.moscow_now()
    if effective_status(db, old, targets[old.day_retake_id], now) != RS.active:
        raise HTTPException(409, 'Registration is not active')
    validate_target(db, debt, targets.get(data.day_retake_id), now)
    if old.day_retake_id == data.day_retake_id:
        return read(db, student, old, now)
    validate_schedule(db, student, debt, targets[data.day_retake_id], exclude_id=old.id)
    old.status = RS.cancelled
    db.flush()
    reg = Registration(student_debt_id=debt.id, day_retake_id=data.day_retake_id, status=RS.active)
    db.add(reg)
    commit(db)
    return read(db, student, reg, now)


@router.delete('/{registration_id}', status_code=204)
def cancel(registration_id: int, student: Student = Depends(api.student_profile), db: Session = Depends(get_db)):
    lock_student(db, student)
    reg, _ = owned_registration(db, student, registration_id)
    targets = lock_retakes(db, [reg.day_retake_id])
    db.refresh(reg)
    if effective_status(db, reg, targets[reg.day_retake_id], api.moscow_now()) != RS.active:
        raise HTTPException(409, 'Registration is not active')
    reg.status = RS.cancelled
    commit(db)
    return Response(status_code=204)
