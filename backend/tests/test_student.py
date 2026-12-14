from datetime import datetime, date, time
from zoneinfo import ZoneInfo

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from app.main import app
from app.core.database import Base, get_db
from app.api.dependencies import require_student
from app.api.v1 import student as api
from app.models import (User, Role, Student, StudentGroup, Teacher, Discipline, Semester,
                        StudentDebt, TimeSlot, DayRetake, Registration, ScheduleLesson)


@pytest.fixture
def client(monkeypatch):
    engine = create_engine('sqlite://', connect_args={'check_same_thread': False}, poolclass=StaticPool)
    Base.metadata.create_all(engine)
    with Session(engine) as db:
        db.add_all([Role(id=1, code='student', name='Student'), Role(id=2, code='teacher', name='Teacher'),
                    User(id=1, role_id=1, full_name='Student', email='s@test.invalid'),
                    User(id=2, role_id=2, full_name='Teacher', email='t@test.invalid'),
                    User(id=3, role_id=1, full_name='Other', email='o@test.invalid'),
                    StudentGroup(id=1, name='G'), Student(id=1, user_id=1, group_id=1),
                    Student(id=2, user_id=3, group_id=1), Teacher(id=1, user_id=2),
                    Discipline(id=1, name='Math', assessment_type='exam'),
                    Semester(id=1, academic_year='2026/2027', course=1, semester=1),
                    TimeSlot(id=1, para_number=1, start_time=time(9), end_time=time(10,30)),
                    StudentDebt(id=1, student_id=1, discipline_id=1, semester_id=1, current_points=12, deadline=date(2026,12,20)),
                    StudentDebt(id=2, student_id=2, discipline_id=1, semester_id=1, current_points=5, deadline=date(2026,12,20)),
                    DayRetake(id=1, discipline_id=1, responsible_teacher_id=1, created_by=2, time_slot_id=1,
                              date=date(2026,12,17), aud_number='A', projected_count=1, status='scheduled'),
                    DayRetake(id=2, discipline_id=1, responsible_teacher_id=1, created_by=2, time_slot_id=1,
                              date=date(2026,12,12), aud_number='A', projected_count=1, status='scheduled'),
                    Registration(id=1, student_debt_id=1, day_retake_id=1, status='active'),
                    ScheduleLesson(id=1, group_id=1, discipline_id=1, teacher_id=1, time_slot_id=1,
                                   date=date(2026,12,17), aud_number='B', lesson_type='lecture')])
        db.commit()
    def override_db():
        with Session(engine) as db:
            yield db
    def override_user():
        return User(id=1, role_id=1, full_name='Student', email='s@test.invalid')
    monkeypatch.setattr(api, 'moscow_now', lambda: datetime(2026,12,13,12,tzinfo=ZoneInfo('Europe/Moscow')))
    app.dependency_overrides[get_db] = override_db
    app.dependency_overrides[require_student] = override_user
    try:
        yield TestClient(app)
    finally:
        app.dependency_overrides.clear()
        engine.dispose()


def test_profile_and_debts(client):
    assert client.get('/api/v1/student/profile').json()['group_name'] == 'G'
    assert [d['id'] for d in client.get('/api/v1/student/debts').json()] == [1]
    assert client.get('/api/v1/student/debts/1').json()['eligible'] is True
    assert client.get('/api/v1/student/debts/2').status_code == 404


def test_debt_includes_optional_sdo_course_url(client):
    detail = '/api/v1/student/debts/1'
    assert client.get(detail).json()['sdo_url'] is None
    db_gen = app.dependency_overrides[get_db]()
    try:
        db = next(db_gen)
        db.get(Discipline, 1).sdo_url = 'https://sdo.example.edu/course/42'
        db.commit()
    finally:
        db_gen.close()
    assert client.get(detail).json()['sdo_url'] == 'https://sdo.example.edu/course/42'
    assert client.get('/api/v1/student/debts').json()[0]['sdo_url'] == 'https://sdo.example.edu/course/42'


def test_statistics(client):
    data = client.get('/api/v1/student/statistics').json()
    assert data['total_debts'] == data['registered_debts'] == data['upcoming_retakes'] == 1


def test_retakes(client):
    rows = client.get('/api/v1/student/debts/1/retakes').json()
    assert [r['id'] for r in rows] == [1]
    assert rows[0]['load_warning'] is True
    assert rows[0]['lesson_conflict'] == 'lecture'
    assert client.get('/api/v1/student/retakes/2').json()['elapsed'] is True
    assert client.get('/api/v1/student/retakes/999').status_code == 404
