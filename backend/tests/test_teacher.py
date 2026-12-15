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
from app.models import User, Role, Teacher, Discipline, ControlledDiscipline, TimeSlot, SchedulePeriod

@pytest.fixture
def client(monkeypatch):
    engine = create_engine('sqlite://', connect_args={'check_same_thread': False}, poolclass=StaticPool)
    Base.metadata.create_all(engine)
    with Session(engine) as db:
        db.add_all([Role(id=1, code='teacher', name='Teacher'), User(id=1, role_id=1, full_name='Teacher', email='t@test.invalid'),
                    Teacher(id=1,user_id=1), Discipline(id=1,name='Math',assessment_type='exam'),
                    Discipline(id=2,name='Other',assessment_type='credit'), ControlledDiscipline(teacher_id=1,discipline_id=1),
                    TimeSlot(id=1,para_number=1,start_time=time(9),end_time=time(10,30)),
                    SchedulePeriod(id=1, start_date=date(2026, 12, 1), end_date=date(2026, 12, 31))])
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
    assert client.get(p+'/disciplines').json() == [{'id': 1, 'name': 'Math', 'assessment_type': 'exam', 'sdo_url': None,
        'debtors_count': 0, 'groups': [], 'upcoming_retakes': 0, 'registered_count': 0, 'projected_count': 0}]
    assert client.get(p+'/disciplines/1/debtors').json()==[]
    assert client.get(p+'/disciplines/1/statistics').json()['total_debts']==0
    assert client.get(p+'/disciplines/2/debtors').status_code==404


def test_discipline_returns_optional_sdo_url(client):
    path = '/api/v1/teacher/disciplines'
    assert client.get(path).json()[0]['sdo_url'] is None
    with next_db() as db:
        db.get(Discipline, 1).sdo_url = 'https://sdo.example.edu/course/42'
        db.commit()
    assert client.get(path).json()[0]['sdo_url'] == 'https://sdo.example.edu/course/42'


def test_discipline_cards_include_groups_and_upcoming_counts(client):
    from app.models import StudentGroup, Student, StudentDebt, Semester, DayRetake, Registration
    with next_db() as db:
        db.add_all([Role(id=2, code='student', name='Student'),
                    User(id=2, role_id=2, full_name='Student', email='s@test.invalid'),
                    User(id=3, role_id=1, full_name='Other teacher', email='other@test.invalid'),
                    User(id=4, role_id=2, full_name='Second student', email='second@test.invalid'),
                    StudentGroup(id=1, name='B'), StudentGroup(id=2, name='A'),
                    Student(id=1, user_id=2, group_id=1), Student(id=2, user_id=4, group_id=2), Teacher(id=2, user_id=3),
                    Semester(id=1, academic_year='2026/2027', course=1, semester=1),
                    Semester(id=2, academic_year='2026/2027', course=1, semester=2),
                    StudentDebt(id=1, student_id=1, discipline_id=1, semester_id=1, current_points=10, deadline=date(2027, 1, 1)),
                    StudentDebt(id=2, student_id=1, discipline_id=1, semester_id=2, current_points=10, deadline=date(2027, 1, 1)),
                    StudentDebt(id=3, student_id=2, discipline_id=1, semester_id=1, current_points=9, deadline=date(2026, 12, 1)),
                    DayRetake(id=1, discipline_id=1, responsible_teacher_id=1, created_by=1, time_slot_id=1, date=date(2026, 12, 17), aud_number='A', projected_count=10, status='scheduled'),
                    DayRetake(id=2, discipline_id=1, responsible_teacher_id=2, created_by=3, time_slot_id=1, date=date(2026, 12, 18), aud_number='A', projected_count=20, status='scheduled'),
                    DayRetake(id=3, discipline_id=1, responsible_teacher_id=1, created_by=1, time_slot_id=1, date=date(2026, 12, 12), aud_number='A', projected_count=100, status='scheduled'),
                    DayRetake(id=4, discipline_id=1, responsible_teacher_id=1, created_by=1, time_slot_id=1, date=date(2026, 12, 19), aud_number='A', projected_count=100, status='cancelled'),
                    Registration(id=1, student_debt_id=1, day_retake_id=1, status='active'),
                    Registration(id=2, student_debt_id=2, day_retake_id=2, status='active'),
                    Registration(id=3, student_debt_id=1, day_retake_id=2, status='cancelled'),
                    Registration(id=4, student_debt_id=3, day_retake_id=1, status='active')])
        db.commit()
    response = client.get('/api/v1/teacher/disciplines')
    assert response.status_code == 200, response.text
    assert response.json()[0] == {'id': 1, 'name': 'Math', 'assessment_type': 'exam', 'sdo_url': None, 'debtors_count': 2,
                                   'groups': ['A', 'B'], 'upcoming_retakes': 2,
                                   'registered_count': 3, 'projected_count': 30}


def test_retake_auditorium_with_building(client):
    p = '/api/v1/teacher/retakes'
    data = dict(discipline_id=1, date='2026-12-17', time_slot_id=1,
                aud_number='А-219 В-78', projected_count=10)
    response = client.post(p, json=data)
    assert response.status_code == 201, response.text
    assert response.json()['aud_number'] == 'А-219 В-78'
    url = p + '/' + str(response.json()['id'])
    assert client.get(url).json()['aud_number'] == 'А-219 В-78'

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


@pytest.mark.parametrize(('moving_type', 'other_types', 'other_status', 'expected'), [
    ('exam', ['credit'], 'active', 409),
    ('credit', ['exam'], 'active', 409),
    ('credit', ['credit'], 'active', 200),
    ('credit', ['credit', 'credit'], 'active', 409),
    ('exam', ['credit'], 'cancelled', 200),
    ('coursework', ['credit'], 'active', 409),
    ('credit', ['coursework'], 'active', 409),
    ('exam', ['coursework'], 'active', 409),
    ('coursework', ['exam'], 'active', 409),
    ('coursework', ['coursework'], 'active', 409),
])
def test_move_checks_student_daily_limit(client, moving_type, other_types, other_status, expected):
    from app.models import StudentGroup, Student, StudentDebt, Semester, DayRetake, Registration
    with next_db() as db:
        db.get(Discipline, 1).assessment_type = moving_type
        db.add_all([TimeSlot(id=2, para_number=2, start_time=time(11), end_time=time(12)),
                    Role(id=2, code='student', name='Student'), User(id=2, role_id=1, full_name='Other teacher', email='t2@test.invalid'), Teacher(id=2, user_id=2), User(id=3, role_id=2, full_name='Student', email='s@test.invalid'),
                    StudentGroup(id=1, name='G'), Student(id=1, user_id=3, group_id=1),
                    Semester(id=1, academic_year='2026/2027', course=1, semester=1),
                    StudentDebt(id=1, student_id=1, discipline_id=1, semester_id=1, current_points=12, deadline=date(2026, 12, 31)),
                    DayRetake(id=1, discipline_id=1, responsible_teacher_id=1, created_by=1, time_slot_id=1, date=date(2026, 12, 17), aud_number='A', projected_count=10, status='scheduled'),
                    Registration(id=1, student_debt_id=1, day_retake_id=1, status='active')])
        for i, kind in enumerate(other_types, 10):
            db.add_all([Discipline(id=i, name=f'D{i}', assessment_type=kind),
                        StudentDebt(id=i, student_id=1, discipline_id=i, semester_id=1, current_points=12, deadline=date(2026, 12, 31)),
                        DayRetake(id=i, discipline_id=i, responsible_teacher_id=2, created_by=2, time_slot_id=2, date=date(2026, 12, 19), aud_number='A', projected_count=10, status='scheduled'),
                        Registration(id=i, student_debt_id=i, day_retake_id=i, status=other_status)])
        db.commit()
    response = client.patch('/api/v1/teacher/retakes/1', json={'date': '2026-12-19'})
    assert response.status_code == expected, response.text
    assert client.get('/api/v1/teacher/retakes/1').json()['date'] == ('2026-12-17' if expected == 409 else '2026-12-19')


def test_teacher_cannot_move_credit_to_registered_students_other_slot(client):
    from app.models import StudentGroup, Student, StudentDebt, Semester, DayRetake, Registration
    with next_db() as db:
        db.get(Discipline, 1).assessment_type = 'credit'
        db.add_all([TimeSlot(id=2, para_number=2, start_time=time(11), end_time=time(12)),
                    Role(id=2, code='student', name='Student'),
                    User(id=2, role_id=1, full_name='Other teacher', email='t2@test.invalid'),
                    Teacher(id=2, user_id=2), User(id=3, role_id=2, full_name='Student', email='s@test.invalid'),
                    StudentGroup(id=1, name='G'), Student(id=1, user_id=3, group_id=1),
                    Semester(id=1, academic_year='2026/2027', course=1, semester=1),
                    StudentDebt(id=1, student_id=1, discipline_id=1, semester_id=1, current_points=12, deadline=date(2026, 12, 31)),
                    StudentDebt(id=2, student_id=1, discipline_id=2, semester_id=1, current_points=12, deadline=date(2026, 12, 31)),
                    DayRetake(id=1, discipline_id=1, responsible_teacher_id=1, created_by=1, time_slot_id=1, date=date(2026, 12, 17), aud_number='A', projected_count=10, status='scheduled'),
                    DayRetake(id=2, discipline_id=2, responsible_teacher_id=2, created_by=2, time_slot_id=2, date=date(2026, 12, 17), aud_number='A', projected_count=10, status='scheduled'),
                    Registration(id=1, student_debt_id=1, day_retake_id=1, status='active'),
                    Registration(id=2, student_debt_id=2, day_retake_id=2, status='active')])
        db.commit()
    response = client.patch('/api/v1/teacher/retakes/1', json={'time_slot_id': 2})
    assert response.status_code == 409
    assert client.get('/api/v1/teacher/retakes/1').json()['time_slot']['id'] == 1
