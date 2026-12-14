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


def test_daily_rules(client):
    from app.main import app
    from app.core.database import get_db
    from app.models import DayRetake, Discipline, StudentDebt, TimeSlot
    from datetime import date, time
    gen = app.dependency_overrides[get_db]()
    db = next(gen)
    try:
        for i in (2, 3):
            db.add(TimeSlot(id=i, para_number=i, start_time=time(10+i), end_time=time(11+i)))
        for i in (3, 4, 5, 6):
            db.add(Discipline(id=i, name=f'D{i}', assessment_type='credit'))
            db.add(StudentDebt(id=i, student_id=1, discipline_id=i, semester_id=1,
                               current_points=12, deadline=date(2026,12,20)))
            db.add(DayRetake(id=i, discipline_id=i, responsible_teacher_id=1, created_by=2,
                            time_slot_id={3:2,4:3,5:1,6:2}[i], date=date(2026,12,17),
                            aud_number='B', projected_count=5, status='scheduled'))
        db.commit()
    finally:
        gen.close()
    def register(i):
        return client.post(P, json={'student_debt_id':i,'day_retake_id':i})
    assert register(3).status_code == 409  # exam + credit
    assert client.delete(P+'/1').status_code == 204
    assert register(3).status_code == 201
    assert register(6).status_code == 409  # same slot
    assert register(4).status_code == 201
    assert register(5).status_code == 409  # third credit
    assert register(1).status_code == 409  # credit + exam


def test_transfer_daily_conflict(client):
    from app.main import app
    from app.core.database import get_db
    from app.models import DayRetake, Discipline, StudentDebt, TimeSlot
    from datetime import date, time
    gen = app.dependency_overrides[get_db]()
    db = next(gen)
    try:
        db.add(TimeSlot(id=2, para_number=2, start_time=time(11), end_time=time(12)))
        db.add(Discipline(id=3, name='Credit', assessment_type='credit'))
        db.add(StudentDebt(id=3, student_id=1, discipline_id=3, semester_id=1,
                           current_points=12, deadline=date(2026,12,20)))
        for i, discipline, day, slot in [(3,3,19,1),(4,1,19,2),(5,1,17,2)]:
            db.add(DayRetake(id=i, discipline_id=discipline, responsible_teacher_id=1, created_by=2,
                            time_slot_id=slot, date=date(2026,12,day), aud_number='B',
                            projected_count=5, status='scheduled'))
        db.commit()
    finally:
        gen.close()
    assert client.post(P, json={'student_debt_id':3,'day_retake_id':3}).status_code == 201
    assert client.patch(P+'/1', json={'day_retake_id':4}).status_code == 409
    assert any(r['id']==1 and r['status']=='active' for r in client.get(P).json())
    assert client.patch(P+'/1', json={'day_retake_id':5}).status_code == 200
