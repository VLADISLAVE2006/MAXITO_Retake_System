from datetime import date
import pytest

from test_student import client
from test_admin import admin_client
from app.core.security import create_access_token
from app.core.database import get_db
from app.main import app
from app.models import DayRetake, Discipline, Registration, StudentDebt


def prepare_swap():
    gen = app.dependency_overrides[get_db]()
    try:
        db = next(gen)
        db.add_all([Discipline(id=3, name='Second exam', assessment_type='exam'),
                    StudentDebt(id=3, student_id=1, discipline_id=3, semester_id=1,
                                current_points=10, deadline=date(2026, 12, 20)),
                    DayRetake(id=3, discipline_id=3, responsible_teacher_id=1, created_by=2,
                              time_slot_id=1, date=date(2026, 12, 18), aud_number='A', projected_count=1, status='scheduled'),
                    DayRetake(id=4, discipline_id=1, responsible_teacher_id=1, created_by=2,
                              time_slot_id=1, date=date(2026, 12, 18), aud_number='A', projected_count=1, status='scheduled'),
                    DayRetake(id=5, discipline_id=3, responsible_teacher_id=1, created_by=2,
                              time_slot_id=1, date=date(2026, 12, 17), aud_number='A', projected_count=1, status='scheduled'),
                    Registration(id=2, student_debt_id=3, day_retake_id=3, status='active')])
        db.commit()
    finally:
        gen.close()


def test_apply_swaps_two_exams_atomically_and_preserves_history(client):
    prepare_swap()
    response = client.post('/api/v1/student/recommendations/apply', json={'items': [
        {'student_debt_id': 1, 'day_retake_id': 4, 'expected_registration_id': 1},
        {'student_debt_id': 3, 'day_retake_id': 5, 'expected_registration_id': 2}]})
    assert response.status_code == 200, response.text
    assert {(item['student_debt_id'], item['day_retake_id']) for item in response.json()['registrations']} == {(1, 4), (3, 5)}
    history = client.get('/api/v1/student/registrations').json()
    assert {(item['day_retake_id'], item['status']) for item in history} == {
        (1, 'cancelled'), (3, 'cancelled'), (4, 'active'), (5, 'active')}


def test_apply_rejects_stale_or_conflicting_plan_without_changes(client):
    prepare_swap()
    path = '/api/v1/student/recommendations/apply'
    original = client.get('/api/v1/student/registrations').json()
    stale = {'items': [{'student_debt_id': 1, 'day_retake_id': 4, 'expected_registration_id': 999},
                       {'student_debt_id': 3, 'day_retake_id': 5, 'expected_registration_id': 2}]}
    assert client.post(path, json=stale).status_code == 409
    conflict = {'items': [{'student_debt_id': 1, 'day_retake_id': 4, 'expected_registration_id': 1}]}
    assert client.post(path, json=conflict).status_code == 409
    assert client.get('/api/v1/student/registrations').json() == original


def test_apply_rechecks_ownership_threshold_dates_and_duplicates(client):
    path = '/api/v1/student/recommendations/apply'
    item = {'student_debt_id': 1, 'day_retake_id': 1, 'expected_registration_id': 1}
    assert client.post(path, json={'items': [item, item]}).status_code == 422
    assert client.post(path, json={'items': [{**item, 'student_debt_id': 2}]}).status_code == 404
    assert client.post(path, json={'items': [{**item, 'day_retake_id': 2}]}).status_code == 409
    gen = app.dependency_overrides[get_db]()
    try:
        db = next(gen)
        db.get(StudentDebt, 1).current_points = 9
        db.commit()
    finally:
        gen.close()
    assert client.post(path, json={'items': [item]}).status_code == 409
    assert client.get('/api/v1/student/registrations').json()[0]['status'] == 'active'


def test_apply_requires_student_role(admin_client):
    path = '/api/v1/student/recommendations/apply'
    payload = {'items': [{'student_debt_id': 1, 'day_retake_id': 1, 'expected_registration_id': 1}]}
    assert admin_client.post(path, json=payload).status_code == 401
    for user_id in (1, 3):
        assert admin_client.post(path, json=payload, headers={'Authorization': 'Bearer ' + create_access_token(user_id)}).status_code == 403


def test_apply_keeps_existing_and_creates_selected_registration(client):
    prepare_swap()
    gen = app.dependency_overrides[get_db]()
    try:
        db = next(gen)
        db.get(Registration, 2).status = 'cancelled'
        db.commit()
    finally:
        gen.close()
    payload = {'items': [{'student_debt_id': 1, 'day_retake_id': 1, 'expected_registration_id': 1},
                         {'student_debt_id': 3, 'day_retake_id': 3, 'expected_registration_id': None}]}
    response = client.post('/api/v1/student/recommendations/apply', json=payload)
    assert response.status_code == 200, response.text
    registrations = response.json()['registrations']
    assert registrations[0]['id'] == 1
    assert registrations[1]['student_debt_id'] == 3 and registrations[1]['id'] != 2
    assert len(client.get('/api/v1/student/registrations').json()) == 3


def test_apply_rolls_back_if_response_preparation_fails(client, monkeypatch):
    from app.api.v1 import registrations
    prepare_swap()
    original = client.get('/api/v1/student/registrations').json()
    original_read = registrations.read
    def fail(*args):
        raise RuntimeError('response failure')
    monkeypatch.setattr(registrations, 'read', fail)
    payload = {'items': [{'student_debt_id': 1, 'day_retake_id': 4, 'expected_registration_id': 1},
                         {'student_debt_id': 3, 'day_retake_id': 5, 'expected_registration_id': 2}]}
    with pytest.raises(RuntimeError, match='response failure'):
        client.post('/api/v1/student/recommendations/apply', json=payload)
    monkeypatch.setattr(registrations, 'read', original_read)
    assert client.get('/api/v1/student/registrations').json() == original
