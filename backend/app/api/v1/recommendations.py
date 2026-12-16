from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session
from app.api.v1 import student as api
from app.api.v1 import registrations as registration_api
from app.core.database import get_db
from app.models import Student, StudentDebt, Registration, DayRetake, TimeSlot, Discipline, ScheduleLesson
from app.models.enums import AssessmentType, RegistrationStatus, RetakeStatus
from app.services.optimizer import Option, optimize, compatible
from app.services.retake_rules import RetakeSlot
from app.schemas.recommendation import ApplyRecommendations, AppliedRecommendations, RecommendationRead

router = APIRouter(prefix='/student', tags=['student'])
WEIGHTS = {'practice':1,'lecture':3,'laboratory':5}

def penalty(count, projected):
    ratio = count / projected
    return 0 if ratio < .5 else 1 if ratio < .8 else 2 if ratio < 1 else 3 if ratio < 1.5 else 5

@router.get('/recommendations', response_model=RecommendationRead)
def recommendations(debt_ids: list[int] = Query(..., min_length=1, max_length=50), allow_transfer: bool=False,
                    student: Student=Depends(api.student_profile), db: Session=Depends(get_db)):
    now = api.moscow_now()
    debts = {r[0].id:r[0] for r in api.debt_rows(db, student.id, now)}
    selected = set(debt_ids)
    if not selected <= debts.keys():
        raise HTTPException(404,'Debt not found')
    if any(debts[d].current_points<10 or debts[d].deadline<now.date() for d in selected):
        raise HTTPException(409,'Selected debt is not eligible')
    active = dict(db.execute(select(Registration.student_debt_id, Registration.day_retake_id)
        .join(StudentDebt, StudentDebt.id==Registration.student_debt_id)
        .join(DayRetake, DayRetake.id==Registration.day_retake_id)
        .join(TimeSlot, TimeSlot.id==DayRetake.time_slot_id)
        .where(StudentDebt.student_id==student.id, Registration.status==RegistrationStatus.active,
               DayRetake.status==RetakeStatus.scheduled, api.upcoming(now))).all())
    history_rows = db.execute(select(DayRetake.date, DayRetake.time_slot_id, Discipline.assessment_type)
        .join(Registration, Registration.day_retake_id == DayRetake.id)
        .join(StudentDebt, StudentDebt.id == Registration.student_debt_id)
        .join(Discipline, Discipline.id == DayRetake.discipline_id)
        .join(TimeSlot, TimeSlot.id == DayRetake.time_slot_id)
        .where(StudentDebt.student_id == student.id, DayRetake.status == RetakeStatus.scheduled,
               DayRetake.date >= now.date(),
               (Registration.status == RegistrationStatus.archived) |
               ((Registration.status == RegistrationStatus.active) & (DayRetake.date == now.date()) &
                (TimeSlot.end_time <= now.time())))).all()
    history = [RetakeSlot(day, slot, kind != AssessmentType.credit) for day, slot, kind in history_rows]
    base = {}
    lessons = {}
    slot_numbers = {slot.id: slot.para_number for slot in db.scalars(select(TimeSlot))}
    discipline_names = dict(db.execute(select(Discipline.id, Discipline.name)).all())
    for lesson in db.scalars(select(ScheduleLesson).where(ScheduleLesson.group_id==student.group_id, ScheduleLesson.date>=now.date())):
        lessons.setdefault(lesson.date, {})[slot_numbers[lesson.time_slot_id]] = lesson
        base[lesson.date] = base.get(lesson.date,0)+WEIGHTS[lesson.lesson_type]
    rows = db.execute(api.retake_query(student.group_id).where(DayRetake.status==RetakeStatus.scheduled, api.upcoming(now),
        DayRetake.discipline_id.in_({debts[d].discipline_id for d in selected|active.keys()}))).all()
    by_id = {r[0].id:r for r in rows}
    def option(d,r):
        retake, discipline, _, slot, count, conflict = r
        exam = discipline.assessment_type != AssessmentType.credit
        # Count the proposed participant once, including unchanged registrations.
        count = count + (0 if active.get(d)==retake.id else 1)
        return Option(d,retake.id,retake.date,slot.id,exam,(10 if exam else 8)+WEIGHTS.get(conflict,-5)+penalty(count,retake.projected_count))
    fixed = [option(d,by_id[r]) for d,r in active.items() if d not in selected or not allow_transfer]
    if any(not compatible(a, history + fixed[:i]) for i,a in enumerate(fixed)):
        raise HTTPException(409,'Existing fixed registrations conflict')
    options = {d:[option(d,r) for r in rows if r[0].discipline_id==debts[d].discipline_id and r[0].date<=debts[d].deadline]
               for d in selected if allow_transfer or d not in active}
    mandatory = set(options)&active.keys()
    # Preserve existing registrations even if a changed deadline makes them unavailable as new targets.
    for d in mandatory:
        if not any(o.retake==active[d] for o in options[d]):
            options[d].append(option(d,by_id[active[d]]))
    options = {debt_id: [o for o in choices if compatible(o, history)] for debt_id, choices in options.items()}
    db.close()
    result,key,timed_out = optimize(options,fixed,mandatory,base,active)
    if result is None:
        raise HTTPException(409,'No compatible schedule preserving existing registrations')
    chosen = sorted([o for o in fixed if o.debt in selected]+list(result),key=lambda o:(o.day,o.slot,o.debt))
    def context(o):
        day = lessons.get(o.day, {})
        number = slot_numbers[o.slot]
        conflict = day.get(number)
        return {"has_gap": conflict is None and any(n < number for n in day) and any(n > number for n in day),
                "conflicting_discipline_name": discipline_names[conflict.discipline_id] if conflict else None}
    return {'items':[{'student_debt_id':o.debt,'action':'keep' if active.get(o.debt)==o.retake else 'transfer' if o.debt in active else 'create',
                      'retake':api.retake_read(by_id[o.retake],now), **context(o)} for o in chosen],
            'unassigned_debt_ids':sorted(selected-{o.debt for o in chosen}), 'total_weight':key[1], 'timed_out':timed_out}


@router.post('/recommendations/apply', response_model=AppliedRecommendations)
def apply_recommendations(data: ApplyRecommendations, student: Student = Depends(api.student_profile),
                          db: Session = Depends(get_db)):
    registration_api.lock_student(db, student)
    debt_ids = {item.student_debt_id for item in data.items}
    debts = {debt.id: debt for debt in db.scalars(
        select(StudentDebt).where(StudentDebt.student_id == student.id, StudentDebt.id.in_(debt_ids))
        .order_by(StudentDebt.id).with_for_update()).all()}
    if len(debts) != len(debt_ids):
        raise HTTPException(404, 'Debt not found')

    existing = db.scalars(select(Registration).join(StudentDebt, StudentDebt.id == Registration.student_debt_id)
                          .where(StudentDebt.student_id == student.id,
                                 Registration.status.in_([RegistrationStatus.active, RegistrationStatus.archived]))).all()
    retake_ids = {item.day_retake_id for item in data.items} | {reg.day_retake_id for reg in existing}
    retakes = registration_api.lock_retakes(db, retake_ids)
    for reg in existing:
        db.refresh(reg)
    now = api.moscow_now()
    active_by_debt = {reg.student_debt_id: reg for reg in existing if reg.status == RegistrationStatus.active}
    replacements = {}
    scheduled = []
    for item in data.items:
        debt = debts[item.student_debt_id]
        target = retakes.get(item.day_retake_id)
        registration_api.validate_target(db, debt, target, now)
        old = active_by_debt.get(debt.id)
        old_status = registration_api.effective_status(db, old, retakes[old.day_retake_id], now) if old else None
        active_id = old.id if old_status == RegistrationStatus.active else None
        if active_id != item.expected_registration_id:
            raise HTTPException(409, 'Registration changed; refresh recommendations')
        replacements[debt.id] = (old, old_status, target)
        scheduled.append(RetakeSlot(target.date, target.time_slot_id,
                                    db.get(Discipline, debt.discipline_id).assessment_type != AssessmentType.credit))

    days = {slot.day for slot in scheduled}
    fixed = []
    for reg in existing:
        retake = retakes[reg.day_retake_id]
        old = replacements.get(reg.student_debt_id)
        if old and old[0] is reg and old[1] == RegistrationStatus.active:
            continue
        if reg.status in (RegistrationStatus.active, RegistrationStatus.archived) and retake.status == RetakeStatus.scheduled and retake.date in days:
            kind = db.get(Discipline, retake.discipline_id).assessment_type
            fixed.append(RetakeSlot(retake.date, retake.time_slot_id, kind != AssessmentType.credit))
    for i, option in enumerate(scheduled):
        if not compatible(option, fixed + scheduled[:i]):
            raise HTTPException(409, 'Retake schedule conflict')

    result = []
    for item in data.items:
        old, old_status, target = replacements[item.student_debt_id]
        if old and old_status == RegistrationStatus.active and old.day_retake_id == target.id:
            result.append(old)
            continue
        if old:
            old.status = RegistrationStatus.cancelled if old_status == RegistrationStatus.active else old_status
        result.append(Registration(student_debt_id=item.student_debt_id, day_retake_id=target.id,
                                   status=RegistrationStatus.active))
    try:
        db.flush()
        db.add_all([reg for reg in result if reg.id is None])
        db.flush()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(409, 'Registration conflict') from exc
    rows = db.execute(api.retake_query(student.group_id).where(
        DayRetake.id.in_({reg.day_retake_id for reg in result})))
    by_id = {row[0].id: row for row in rows}
    output = [registration_api.read(db, student, reg, now, by_id[reg.day_retake_id]) for reg in result]
    registration_api.commit(db)
    return {'registrations': output}
