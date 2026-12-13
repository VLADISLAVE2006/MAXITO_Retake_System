from test_student import client
from app.api.v1 import student as api
from datetime import datetime
from zoneinfo import ZoneInfo

P = '/api/v1/student/registrations'


def test_cancel_and_create(client):
    assert client.get(P).json()[0]['status'] == 'active'
    data = {'student_debt_id': 1, 'day_retake_id': 1}
    assert client.post(P, json=data).status_code == 409
    assert client.post(P, json={**data, 'student_debt_id': 2}).status_code == 404
    assert client.delete(P+'/1').status_code == 204
    result = client.post(P, json=data)
    assert result.status_code == 201, result.text
    assert result.json()['retake']['load_warning'] is True
    assert {r['status'] for r in client.get(P).json()} == {'active', 'cancelled'}


def test_transfer_rejected_preserves_old(client):
    assert client.patch(P+'/1', json={'day_retake_id': 2}).status_code == 409
    assert client.get(P).json()[0]['status'] == 'active'
    assert client.patch(P+'/1', json={'day_retake_id': 1}).status_code == 200
    assert client.delete(P+'/999').status_code == 404


def test_elapsed(client, monkeypatch):
    monkeypatch.setattr(api, 'moscow_now', lambda: datetime(2026,12,18,12,tzinfo=ZoneInfo('Europe/Moscow')))
    assert client.get(P).json()[0]['status'] == 'archived'
    assert client.delete(P+'/1').status_code == 409


def test_transfer_success(client):
    from app.main import app
    from app.core.database import get_db
    from app.models import DayRetake
    from datetime import date
    gen = app.dependency_overrides[get_db]()
    db = next(gen)
    try:
        db.add(DayRetake(id=3, discipline_id=1, responsible_teacher_id=1, created_by=2,
                         time_slot_id=1, date=date(2026,12,19), aud_number='B', projected_count=1, status='scheduled'))
        db.commit()
    finally:
        gen.close()
    result = client.patch(P+'/1', json={'day_retake_id': 3})
    assert result.status_code == 200, result.text
    assert result.json()['id'] != 1
    assert {r['id']: r['status'] for r in client.get(P).json()} == {1:'cancelled', result.json()['id']:'active'}
