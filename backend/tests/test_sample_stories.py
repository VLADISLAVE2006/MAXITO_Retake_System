from datetime import datetime, time, timedelta
from zoneinfo import ZoneInfo

from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from app.core.database import Base, get_db
from app.main import app
from app.models import Role, SchedulePeriod, TimeSlot
from scripts.seed_sample import PASSWORD, seed_sample


def test_sample_stories(monkeypatch):
    today = datetime.now(ZoneInfo('Europe/Moscow')).date()
    engine = create_engine('sqlite://', connect_args={'check_same_thread': False}, poolclass=StaticPool)
    Base.metadata.create_all(engine)
    with Session(engine) as db:
        db.add_all([Role(code=code, name=code) for code in ('student', 'teacher', 'admin')])
        db.add_all([TimeSlot(para_number=i, start_time=time(i + 8), end_time=time(i + 8, 30))
                    for i in range(1, 8)])
        db.add(SchedulePeriod(id=1))
        db.commit()
        seed_sample(db, today)
        db.commit()

    def session():
        with Session(engine) as db:
            yield db

    monkeypatch.setitem(app.dependency_overrides, get_db, session)
    client = TestClient(app, base_url='http://testserver/api/v1/')

    def login(name):
        response = client.post('auth/login', json={'email': name + '@example.invalid', 'password': PASSWORD})
        client.headers['Authorization'] = 'Bearer ' + response.json()['access_token']

    login('admin')
    dashboard = client.get('admin/disciplines?status=not_scheduled').json()
    assert dashboard['statistics']['unscheduled_disciplines'] == 1
    subject, = dashboard['disciplines']
    sid = subject['id']
    assert subject['name'] == 'Тестирование программного обеспечения'

    login('teacher.orlov')
    day = (today + timedelta(days=8)).isoformat()
    params = dict(discipline_id=sid, date=day, time_slot_id=7)
    availability = client.get('teacher/recommendations', params=params).json()
    assert availability['availability_percentage'] == 33.33
    assert 16.67 == client.get(
        'teacher/recommendations', params={**params, 'time_slot_id': 4}).json()['availability_percentage']
    response = client.post('teacher/retakes', json=dict(**params, aud_number='А-101', projected_count=15))
    assert response.status_code == 201, response.text
    rid = response.json()['id']

    login('polina.belova')
    debt = next(d for d in client.get('student/debts').json() if d['discipline_id'] == sid)
    assert debt['eligible']
    assert client.get(f"student/debts/{debt['id']}/retakes").json()[0]['id'] == rid
    booking = dict(student_debt_id=debt['id'], day_retake_id=rid)
    assert client.post('student/registrations', json=booking).status_code == 201
    assert any(r['day_retake_id'] == rid and r['status'] == 'active'
               for r in client.get('student/registrations').json())

    login('teacher.orlov')
    path = f'teacher/retakes/{rid}'
    assert any(r['id'] == rid and r['can_edit'] for r in client.get('teacher/retakes').json())
    participant, = client.get(path + '/participants').json()
    assert participant['debt_id'] == debt['id']
    assert client.patch(path, json={'aud_number': 'А-102'}).status_code == 200
    assert client.get(path).json()['aud_number'] == 'А-102'

    login('admin')
    assert client.get('admin/disciplines').json()['statistics']['unscheduled_disciplines'] == 0
    detail = client.get(f'admin/disciplines/{sid}').json()
    assert len(detail['debts']) == subject['debtors_count']
    assert detail['retakes'][0]['aud_number'] == 'А-102'
    assert {r['id'] for r in client.get('admin/retakes', params={'discipline_id': sid}).json()} == {rid}

    login('anna.sokolova')
    ids = [d['id'] for d in client.get('student/debts').json() if not d['active_registration_id']]
    before = client.get('student/registrations').json()
    plan = client.get('student/recommendations', params={'debt_ids': ids}).json()
    assert client.get('student/registrations').json() == before
    items = [dict(student_debt_id=i['student_debt_id'], day_retake_id=i['retake']['id'],
                  expected_registration_id=None) for i in plan['items']]
    assert len(items) == len(ids) == 4
    assert client.post('student/recommendations/apply', json={'items': items}).status_code == 200
    assert len(client.get('student/registrations').json()) == len(before) + len(items)
    engine.dispose()
