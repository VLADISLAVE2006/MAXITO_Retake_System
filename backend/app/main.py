from datetime import datetime, timezone

from fastapi import Depends, FastAPI, HTTPException
from pydantic import BaseModel
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import Discipline, DisciplineDebt, Registration, RetakeSchedule, RetakeSession, StudentData, StudentGroup, TeacherData, TeacherDiscipline, User

app = FastAPI(title='Сервис организации пересдач')


class BookingRequest(BaseModel):
    debt_id: int


def session_details(db: Session, session: RetakeSession):
    count = db.scalar(select(func.count(Registration.id)).where(Registration.retake_session_id == session.id, Registration.status == 'active'))
    return {'id': session.id, 'schedule_id': session.schedule_id, 'starts_at': session.starts_at, 'ends_at': session.ends_at, 'seat_limit': session.seat_limit, 'registered_count': count, 'is_full': count >= session.seat_limit}


@app.get('/retake-sessions')
def list_retake_sessions(db: Session = Depends(get_db)):
    sessions = db.scalars(select(RetakeSession).where(RetakeSession.status == 'scheduled').order_by(RetakeSession.starts_at)).all()
    return [session_details(db, session) for session in sessions]


@app.get('/students/{student_id}/retake-sessions')
def student_retake_sessions(student_id: int, db: Session = Depends(get_db)):
    if db.get(StudentData, student_id) is None:
        raise HTTPException(404, 'Студент не найден')
    sessions = db.scalars(select(RetakeSession).join(RetakeSchedule).join(DisciplineDebt, (DisciplineDebt.discipline_id == RetakeSchedule.discipline_id) & (DisciplineDebt.academic_period_id == RetakeSchedule.academic_period_id)).where(DisciplineDebt.student_id == student_id, DisciplineDebt.status == 'open', RetakeSession.status == 'scheduled').order_by(RetakeSession.starts_at)).all()
    return [session_details(db, session) for session in sessions]


@app.post('/retake-sessions/{session_id}/registrations', status_code=201)
def register_for_retake(session_id: int, body: BookingRequest, db: Session = Depends(get_db)):
    session = db.get(RetakeSession, session_id)
    debt = db.get(DisciplineDebt, body.debt_id)
    if session is None or session.status != 'scheduled' or debt is None:
        raise HTTPException(404, 'Пересдача или задолженность не найдена')
    schedule = db.get(RetakeSchedule, session.schedule_id)
    if debt.status != 'open' or debt.point_count < 10 or debt.discipline_id != schedule.discipline_id or debt.academic_period_id != schedule.academic_period_id:
        raise HTTPException(400, 'Запись на эту пересдачу недоступна')
    starts_at = session.starts_at
    if starts_at.tzinfo is None:
        starts_at = starts_at.replace(tzinfo=timezone.utc)
    if starts_at <= datetime.now(timezone.utc):
        raise HTTPException(400, 'Пересдача уже началась')
    existing = db.scalar(select(Registration.id).where(Registration.debt_id == debt.id, Registration.retake_session_id == session.id, Registration.status == 'active'))
    if existing is not None:
        raise HTTPException(409, 'Студент уже записан на эту пересдачу')
    is_full = session_details(db, session)['is_full']
    registration = Registration(debt_id=debt.id, retake_session_id=session.id, status='active', registered_at=datetime.now(timezone.utc))
    db.add(registration)
    db.commit()
    return {'id': registration.id, 'is_full': is_full}


@app.get('/health')
def health():
    return {'status': 'ok'}


@app.get('/teachers/{teacher_id}/disciplines')
def teacher_disciplines(teacher_id: int, db: Session = Depends(get_db)):
    if db.get(TeacherData, teacher_id) is None:
        raise HTTPException(404, 'Преподаватель не найден')
    disciplines = db.scalars(select(Discipline).join(TeacherDiscipline).where(TeacherDiscipline.teacher_id == teacher_id).order_by(Discipline.name, Discipline.id)).all()
    return [{'id': d.id, 'name': d.name} for d in disciplines]


@app.get('/teachers/{teacher_id}/disciplines/{discipline_id}/debts')
def discipline_debts(teacher_id: int, discipline_id: int, db: Session = Depends(get_db)):
    assignment = db.scalar(select(TeacherDiscipline.id).where(TeacherDiscipline.teacher_id == teacher_id, TeacherDiscipline.discipline_id == discipline_id))
    if assignment is None:
        raise HTTPException(404, 'Дисциплина преподавателя не найдена')
    rows = db.execute(select(User.id, User.full_name, StudentGroup.name, DisciplineDebt.point_count).join(StudentData, StudentData.user_id == User.id).join(StudentGroup, StudentGroup.id == StudentData.group_id).join(DisciplineDebt, DisciplineDebt.student_id == StudentData.id).where(DisciplineDebt.discipline_id == discipline_id, DisciplineDebt.status == 'open').order_by(User.full_name, User.id)).all()
    students = [{'id': row.id, 'full_name': row.full_name, 'group': row.name, 'points': row.point_count, 'eligible': row.point_count >= 10} for row in rows]
    return {'count': len(students), 'students': students}
