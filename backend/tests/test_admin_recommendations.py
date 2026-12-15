from test_admin import admin_client
from datetime import date

from app.core.database import get_db
from app.core.security import create_access_token
from app.main import app
from app.models import DayRetake


def auth(user_id):
    return {'Authorization': 'Bearer ' + create_access_token(user_id)}


def test_admin_recommendations_match_teacher_algorithm(admin_client):
    params = {'discipline_id': 1, 'date': '2026-12-17', 'time_slot_id': 1}
    admin = admin_client.get('/api/v1/admin/recommendations', params=params, headers=auth(1))
    teacher = admin_client.get('/api/v1/teacher/recommendations', params=params, headers=auth(3))
    assert admin.status_code == teacher.status_code == 200
    assert admin.json() == teacher.json()
    assert admin.json()['total_debtors'] == 1
    assert admin.json()['availability_percentage'] == 100


def test_admin_recommendations_validate_access_and_inputs(admin_client):
    path = '/api/v1/admin/recommendations'
    params = {'discipline_id': 2, 'date': '2026-12-17', 'time_slot_id': 1}
    assert admin_client.get(path, params=params, headers=auth(1)).status_code == 200
    assert admin_client.get(path, params={**params, 'discipline_id': 999}, headers=auth(1)).status_code == 404
    assert admin_client.get(path, params={**params, 'time_slot_id': 999}, headers=auth(1)).status_code == 404
    assert admin_client.get(path, params={**params, 'date': 'invalid'}, headers=auth(1)).status_code == 422
    assert admin_client.get(path, params=params).status_code == 401
    assert admin_client.get(path, params=params, headers=auth(2)).status_code == 403
    assert admin_client.get(path, params=params, headers=auth(3)).status_code == 403


def test_admin_recommendations_report_same_conflicts_as_teacher(admin_client):
    gen = app.dependency_overrides[get_db]()
    db = next(gen)
    db.add(DayRetake(discipline_id=2, responsible_teacher_id=2, created_by=4,
                     time_slot_id=1, date=date(2026, 12, 17), aud_number='A',
                     projected_count=10, status='scheduled'))
    db.commit()
    gen.close()
    params = {'discipline_id': 1, 'date': '2026-12-17', 'time_slot_id': 1}
    admin = admin_client.get('/api/v1/admin/recommendations', params=params, headers=auth(1))
    teacher = admin_client.get('/api/v1/teacher/recommendations', params=params, headers=auth(3))
    assert admin.status_code == teacher.status_code == 200
    assert admin.json() == teacher.json()
    assert admin.json()['unavailable_debtors'] == 1
    assert admin.json()['conflict_reasons']['time_slot_conflict'] == 1
