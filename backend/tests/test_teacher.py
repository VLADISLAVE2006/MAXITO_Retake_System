from datetime import datetime, date, time
from zoneinfo import ZoneInfo
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool
from app.main import app
from app.core.database import Base, get_db
from app.api.dependencies import require_teacher
from app.api.v1 import teacher as api
from app.models import User, Role, Teacher, Discipline, ControlledDiscipline, TimeSlot

@pytest.fixture
def client(monkeypatch):
    engine = create_engine('sqlite://', connect_args={'check_same_thread': False}, poolclass=StaticPool)
    Base.metadata.create_all(engine)
    with Session(engine) as db:
        db.add_all([Role(id=1, code='teacher', name='Teacher'), User(id=1, role_id=1, full_name='Teacher', email='t@test.invalid'),
                    Teacher(id=1,user_id=1), Discipline(id=1,name='Math',assessment_type='exam'),
                    Discipline(id=2,name='Other',assessment_type='credit'), ControlledDiscipline(teacher_id=1,discipline_id=1),
                    TimeSlot(id=1,para_number=1,start_time=time(9),end_time=time(10,30))])
        db.commit()
    def override_db():
        with Session(engine) as db:
            yield db
    app.dependency_overrides[get_db] = override_db
    app.dependency_overrides[require_teacher] = lambda: User(id=1,role_id=1,full_name='Teacher',email='t@test.invalid')
    monkeypatch.setattr(api,'now_moscow',lambda: datetime(2026,12,13,12,tzinfo=ZoneInfo('Europe/Moscow')))
    try:
        yield TestClient(app)
    finally:
        app.dependency_overrides.clear()
        engine.dispose()

def test_read(client):
    p='/api/v1/teacher'
    assert client.get(p+'/profile').json()['id']==1
    assert [d['id'] for d in client.get(p+'/disciplines').json()]==[1]
    assert client.get(p+'/disciplines/1/debtors').json()==[]
    assert client.get(p+'/disciplines/1/statistics').json()['total_debts']==0
    assert client.get(p+'/disciplines/2/debtors').status_code==404

def test_lifecycle(client):
    p='/api/v1/teacher/retakes'
    data=dict(discipline_id=1,date='2026-12-17',time_slot_id=1,aud_number='A',projected_count=10)
    assert client.post(p,json={**data,'discipline_id':2}).status_code==404
    assert client.post(p,json={**data,'date':'2026-12-12'}).status_code==409
    response=client.post(p,json=data)
    assert response.status_code==201, response.text
    url=p+'/'+str(response.json()['id'])
    assert client.post(p,json=data).status_code==409
    assert len(client.get(p).json())==1
    assert client.get(url).json()['can_edit'] is True
    assert client.patch(url,json={'aud_number':'B'}).json()['aud_number']=='B'
    assert client.get(url+'/participants').json()==[]
    assert client.delete(url).status_code==204
    assert client.get(url).json()['status']=='cancelled'
    assert client.patch(url,json={'aud_number':'C'}).status_code==409

def test_advance_and_replacement(client, monkeypatch):
    p = '/api/v1/teacher/retakes'
    data = dict(discipline_id=1,date='2026-12-14',time_slot_id=1,aud_number='A',projected_count=10)
    assert client.post(p,json=data).status_code == 409
    with next_db() as db:
        db.add_all([User(id=2,role_id=1,full_name='Second',email='second@test.invalid'), Teacher(id=2,user_id=2), ControlledDiscipline(teacher_id=2,discipline_id=1)])
        db.commit()
    assert len(client.get('/api/v1/teacher/disciplines/1/teachers').json()) == 2
    response = client.post(p,json={**data,'date':'2026-12-15'})
    assert response.status_code == 201, response.text
    url = p+'/'+str(response.json()['id'])
    monkeypatch.setattr(api,'now_moscow',lambda: datetime(2026,12,14,12,tzinfo=ZoneInfo('Europe/Moscow')))
    assert client.get(url).json()['can_edit'] is False
    assert client.patch(url,json={'aud_number':'B'}).status_code == 409
    assert client.delete(url).status_code == 409
    assert client.patch(url,json={'responsible_teacher_id':2,'aud_number':'B'}).status_code == 409
    result = client.patch(url,json={'responsible_teacher_id':2})
    assert result.status_code == 200, result.text
    assert result.json()['responsible_teacher_id'] == 2
    assert result.json()['created_by'] == 1
    assert client.patch(url,json={'responsible_teacher_id':1}).status_code == 403

def next_db():
    from contextlib import contextmanager
    return contextmanager(app.dependency_overrides[get_db])()

@pytest.mark.parametrize('kind,expected',[('lecture',409),('practice',201),('laboratory',201)])
def test_lesson_conflict(client,kind,expected):
    from app.models import StudentGroup, ScheduleLesson
    with next_db() as db:
        db.add(StudentGroup(id=1,name='G'))
        db.add(ScheduleLesson(group_id=1,discipline_id=1,teacher_id=1,time_slot_id=1,date=date(2026,12,17),aud_number='A',lesson_type=kind))
        db.commit()
    assert client.post('/api/v1/teacher/retakes',json=dict(discipline_id=1,date='2026-12-17',time_slot_id=1,aud_number='A',projected_count=10)).status_code == expected
