from collections import defaultdict
from datetime import date as Date
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session
from app.api.v1.teacher import teacher_profile, check_discipline
from app.core.database import get_db
from app.models import Teacher, Discipline, StudentDebt, DayRetake, TimeSlot
from app.models.enums import AssessmentType, RetakeStatus
from app.schemas.teacher_recommendation import SlotAvailabilityRead, TeacherRecommendationRead
from app.services.retake_rules import RetakeSlot
from app.services.teacher_optimizer import evaluate

router = APIRouter(prefix='/teacher', tags=['teacher'])


@router.get('/recommendations', response_model=TeacherRecommendationRead)
def recommendations(discipline_id: int, date: Date, time_slot_id: int,
                    teacher: Teacher = Depends(teacher_profile), db: Session = Depends(get_db)):
    check_discipline(db, teacher, discipline_id)
    return calculate_recommendations(db, discipline_id, date, time_slot_id)


def calculate_recommendations(db: Session, discipline_id: int, date: Date, time_slot_id: int):
    if db.get(TimeSlot, time_slot_id) is None:
        raise HTTPException(404, 'Time slot not found')
    discipline, audience, alternatives = availability_data(db, discipline_id, date)
    potential = RetakeSlot(date, time_slot_id, discipline.assessment_type != AssessmentType.credit)
    return evaluate(potential, audience, alternatives)


def availability_data(db: Session, discipline_id: int, date: Date):
    discipline = db.get(Discipline, discipline_id)
    if discipline is None:
        raise HTTPException(404, 'Discipline not found')
    audience_query = select(StudentDebt.student_id).where(
        StudentDebt.discipline_id == discipline_id, StudentDebt.current_points >= 10,
        StudentDebt.deadline >= date).distinct()
    audience = set(db.scalars(audience_query))
    alternatives = defaultdict(lambda: defaultdict(set))
    if audience:
        rows = db.execute(select(StudentDebt.student_id, StudentDebt.id, DayRetake.time_slot_id,
                                 Discipline.assessment_type)
            .join(DayRetake, DayRetake.discipline_id == StudentDebt.discipline_id)
            .join(Discipline, Discipline.id == StudentDebt.discipline_id)
            .where(StudentDebt.student_id.in_(audience_query), StudentDebt.discipline_id != discipline_id,
                   DayRetake.date == date, DayRetake.status == RetakeStatus.scheduled))
        for student, debt, slot, kind in rows:
            alternatives[student][debt].add(RetakeSlot(date, slot, kind != AssessmentType.credit))
    return discipline, audience, alternatives


def calculate_daily_availability(db: Session, discipline_id: int, date: Date):
    discipline, audience, alternatives = availability_data(db, discipline_id, date)
    slots = db.scalars(select(TimeSlot).order_by(TimeSlot.para_number)).all()
    return [SlotAvailabilityRead(time_slot_id=slot.id, availability_percentage=evaluate(
        RetakeSlot(date, slot.id, discipline.assessment_type != AssessmentType.credit),
        audience, alternatives)['availability_percentage']) for slot in slots]


@router.get('/availability', response_model=list[SlotAvailabilityRead])
def availability(discipline_id: int, date: Date, teacher: Teacher = Depends(teacher_profile),
                 db: Session = Depends(get_db)):
    check_discipline(db, teacher, discipline_id)
    return calculate_daily_availability(db, discipline_id, date)
