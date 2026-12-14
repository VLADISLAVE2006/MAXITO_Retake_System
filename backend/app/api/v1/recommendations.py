from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select
from sqlalchemy.orm import Session
from app.api.v1 import student as api
from app.core.database import get_db
from app.models import Student, StudentDebt, Registration, DayRetake, TimeSlot, Discipline, ScheduleLesson
from app.models.enums import AssessmentType, RegistrationStatus, RetakeStatus
from app.services.optimizer import Option, optimize, compatible
from app.services.retake_rules import RetakeSlot
from app.schemas.recommendation import RecommendationRead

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
    for lesson in db.scalars(select(ScheduleLesson).where(ScheduleLesson.group_id==student.group_id, ScheduleLesson.date>=now.date())):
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
    result,key,timed_out = optimize(options,fixed,mandatory,base,active)
    if result is None:
        raise HTTPException(409,'No compatible schedule preserving existing registrations')
    chosen = sorted([o for o in fixed if o.debt in selected]+list(result),key=lambda o:(o.day,o.slot,o.debt))
    return {'items':[{'student_debt_id':o.debt,'action':'keep' if active.get(o.debt)==o.retake else 'transfer' if o.debt in active else 'create',
                      'retake':api.retake_read(by_id[o.retake],now)} for o in chosen],
            'unassigned_debt_ids':sorted(selected-{o.debt for o in chosen}), 'total_weight':key[1], 'timed_out':timed_out}
