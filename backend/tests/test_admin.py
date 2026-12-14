from datetime import date, datetime, time
from zoneinfo import ZoneInfo

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from app.main import app
from app.core.database import Base, get_db
from app.core.security import create_access_token
from app.api.v1 import admin
from app.models import (Role, User, Teacher, Student, StudentGroup, Discipline,
                        ControlledDiscipline, StudentDebt, Semester, DayRetake, TimeSlot, Registration)


@pytest.fixture
def admin_client(monkeypatch):
    engine = create_engine('sqlite://', connect_args={'check_same_thread': False}, poolclass=StaticPool)
    Base.metadata.create_all(engine)
    with Session(engine) as db:
        db.add_all([Role(id=1, code='admin', name='Admin'), Role(id=2, code='student', name='Student'),
                    Role(id=3, code='teacher', name='Teacher'),
                    User(id=1, role_id=1, full_name='Admin', email='a@example.invalid', password_hash='hash'),
                    User(id=2, role_id=2, full_name='Student', email='s@example.invalid', password_hash='hash'),
                    User(id=3, role_id=3, full_name='Teacher', email='t@example.invalid', password_hash='hash'),
                    User(id=4, role_id=3, full_name='Teacher 2', email='t2@example.invalid', password_hash='hash'),
                    StudentGroup(id=1, name='G1'), Student(id=1, user_id=2, group_id=1),
                    Teacher(id=1, user_id=3), Teacher(id=2, user_id=4),
                    Discipline(id=1, name='Math', assessment_type='exam'),
                    Discipline(id=2, name='History', assessment_type='credit'),
                    Discipline(id=3, name='No debts', assessment_type='credit'),
                    ControlledDiscipline(teacher_id=1, discipline_id=1),
                    ControlledDiscipline(teacher_id=2, discipline_id=1),
                    Semester(id=1, academic_year='2026/2027', course=1, semester=1),
                    Semester(id=2, academic_year='2026/2027', course=1, semester=2),
                    StudentDebt(id=1, student_id=1, discipline_id=1, semester_id=1, current_points=10, deadline=date(2026, 12, 31)),
                    StudentDebt(id=2, student_id=1, discipline_id=1, semester_id=2, current_points=10, deadline=date(2026, 12, 31)),
                    StudentDebt(id=3, student_id=1, discipline_id=2, semester_id=1, current_points=9, deadline=date(2026, 12, 31)),
                    TimeSlot(id=1, para_number=1, start_time=time(9), end_time=time(10, 30)),
                    DayRetake(id=1, discipline_id=1, responsible_teacher_id=1, created_by=3, time_slot_id=1,
                              date=date(2026, 12, 17), aud_number='A', projected_count=10, status='scheduled'),
                    DayRetake(id=2, discipline_id=2, responsible_teacher_id=2, created_by=4, time_slot_id=1,
                              date=date(2026, 12, 18), aud_number='A', projected_count=10, status='cancelled'),
                    DayRetake(id=3, discipline_id=3, responsible_teacher_id=1, created_by=3, time_slot_id=1,
                              date=date(2026, 12, 19), aud_number='A', projected_count=10, status='scheduled'),
                    Registration(id=1, student_debt_id=1, day_retake_id=1, status='active'),
                    Registration(id=2, student_debt_id=2, day_retake_id=1, status='cancelled')])
        db.commit()
    def override_db():
        with Session(engine) as db:
            yield db
    app.dependency_overrides[get_db] = override_db
    monkeypatch.setattr(admin, 'now_moscow', lambda: datetime(2026, 12, 13, 12, tzinfo=ZoneInfo('Europe/Moscow')))
    try:
        yield TestClient(app)
    finally:
        app.dependency_overrides.clear()
        engine.dispose()


def test_admin_dashboard_groups_disciplines_and_filters(admin_client):
    headers = {'Authorization': 'Bearer ' + create_access_token(1)}
    response = admin_client.get('/api/v1/admin/disciplines', headers=headers)
    assert response.status_code == 200, response.text
    body = response.json()
    assert body['statistics'] == {'total_disciplines': 2, 'scheduled_disciplines': 1,
                                  'unscheduled_disciplines': 1, 'total_students': 1,
                                  'upcoming_retakes': 2}
    items = {d['name']: d for d in body['disciplines']}
    assert set(items) == {'Math', 'History'}
    assert items['Math']['debtors_count'] == 1
    assert items['Math']['groups'] == ['G1']
    assert items['Math']['upcoming_retakes'] == 1
    assert items['Math']['status'] == 'scheduled'
    assert items['History']['status'] == 'not_scheduled'
    filtered = admin_client.get('/api/v1/admin/disciplines?status=not_scheduled', headers=headers).json()
    assert [d['name'] for d in filtered['disciplines']] == ['History']
    assert filtered['statistics'] == body['statistics']
    assert admin_client.get('/api/v1/admin/disciplines?status=other', headers=headers).status_code == 422


def test_admin_dashboard_requires_admin(admin_client):
    assert admin_client.get('/api/v1/admin/disciplines').status_code == 401
    for user_id in (2, 3):
        headers = {'Authorization': 'Bearer ' + create_access_token(user_id)}
        assert admin_client.get('/api/v1/admin/disciplines', headers=headers).status_code == 403


def test_admin_discipline_detail_returns_debts_and_retakes(admin_client):
    headers = {'Authorization': 'Bearer ' + create_access_token(1)}
    response = admin_client.get('/api/v1/admin/disciplines/1', headers=headers)
    assert response.status_code == 200, response.text
    body = response.json()
    assert (body['id'], body['name'], body['assessment_type']) == (1, 'Math', 'exam')
    assert body['groups'] == ['G1']
    assert body['debtors_count'] == 1
    assert [(d['debt_id'], d['student_id'], d['full_name'], d['group_name'], d['current_points'])
            for d in body['debts']] == [(1, 1, 'Student', 'G1', 10), (2, 1, 'Student', 'G1', 10)]
    assert len(body['retakes']) == 1
    retake = body['retakes'][0]
    assert (retake['id'], retake['responsible_teacher_id'], retake['teacher_name']) == (1, 1, 'Teacher')
    assert (retake['date'], retake['aud_number'], retake['registered_count']) == ('2026-12-17', 'A', 1)
    assert retake['time_slot']['para_number'] == 1


def test_admin_discipline_detail_handles_empty_missing_and_access(admin_client):
    path = '/api/v1/admin/disciplines/'
    headers = {'Authorization': 'Bearer ' + create_access_token(1)}
    assert admin_client.get(path + '999', headers=headers).status_code == 404
    body = admin_client.get(path + '3', headers=headers).json()
    assert body['debtors_count'] == 0
    assert body['groups'] == [] and body['debts'] == []
    assert len(body['retakes']) == 1
    assert admin_client.get(path + '2', headers=headers).json()['retakes'][0]['status'] == 'cancelled'
    assert admin_client.get(path + '1').status_code == 401
    for user_id in (2, 3):
        assert admin_client.get(path + '1', headers={'Authorization': 'Bearer ' + create_access_token(user_id)}).status_code == 403
