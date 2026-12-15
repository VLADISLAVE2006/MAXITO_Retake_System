from datetime import date, time

from test_admin import admin_client
from app.core.database import get_db
from app.core.security import create_access_token
from app.main import app
from app.models import DayRetake, Discipline, TimeSlot


def auth(user_id):
    return {'Authorization': 'Bearer ' + create_access_token(user_id)}


def test_daily_availability_matches_per_slot_recommendations(admin_client):
    gen = app.dependency_overrides[get_db]()
    db = next(gen)
    db.get(Discipline, 1).assessment_type = 'credit'
    db.add_all([
        TimeSlot(id=7, para_number=2, start_time=time(10, 40), end_time=time(12, 10)),
        TimeSlot(id=3, para_number=3, start_time=time(12, 40), end_time=time(14, 10)),
        DayRetake(discipline_id=2, responsible_teacher_id=2, created_by=4,
                  time_slot_id=7, date=date(2026, 12, 17), aud_number='A',
                  projected_count=10, status='scheduled'),
    ])
    db.commit()
    gen.close()
    params = {'discipline_id': 1, 'date': '2026-12-17'}
    for role, user_id in [('teacher', 3), ('admin', 1)]:
        daily = admin_client.get(f'/api/v1/{role}/availability', params=params, headers=auth(user_id))
        assert daily.status_code == 200, daily.text
        assert [item['time_slot_id'] for item in daily.json()] == [1, 7, 3]
        assert [item['availability_percentage'] for item in daily.json()] == [100.0, 0.0, 100.0]
        for item in daily.json():
            per_slot = admin_client.get(f'/api/v1/{role}/recommendations',
                params={**params, 'time_slot_id': item['time_slot_id']}, headers=auth(user_id))
            assert item['availability_percentage'] == per_slot.json()['availability_percentage']


def test_daily_availability_access_and_empty_audience(admin_client):
    params = {'discipline_id': 1, 'date': '2027-01-02'}
    path = '/api/v1/teacher/availability'
    response = admin_client.get(path, params=params, headers=auth(3))
    assert response.status_code == 200
    assert response.json() == [{'time_slot_id': 1, 'availability_percentage': 0.0}]
    assert admin_client.get(path, params={**params, 'discipline_id': 2}, headers=auth(3)).status_code == 404
    assert admin_client.get(path, params=params, headers=auth(2)).status_code == 403
    assert admin_client.get(path, params=params).status_code == 401
    admin = '/api/v1/admin/availability'
    assert admin_client.get(admin, params={**params, 'discipline_id': 2}, headers=auth(1)).status_code == 200
    assert admin_client.get(admin, params={**params, 'discipline_id': 999}, headers=auth(1)).status_code == 404
    assert admin_client.get(admin, params={**params, 'date': 'invalid'}, headers=auth(1)).status_code == 422
    assert admin_client.get(admin, params=params, headers=auth(3)).status_code == 403
