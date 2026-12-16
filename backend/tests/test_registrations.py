from test_student import client
from app.api.v1 import student as api
from datetime import datetime
from zoneinfo import ZoneInfo
import pytest

P = '/api/v1/student/registrations'


@pytest.mark.parametrize(('existing_kind', 'new_kind', 'existing_count', 'expected'), [
    ('credit', 'credit', 1, 201),
    ('credit', 'credit', 2, 409),
    ('credit', 'exam', 1, 409),
    ('exam', 'credit', 1, 409),
    ('exam', 'exam', 1, 409),
    ('credit', 'coursework', 1, 409),
    ('coursework', 'credit', 1, 409),
    ('exam', 'coursework', 1, 409),
    ('coursework', 'exam', 1, 409),
    ('coursework', 'coursework', 1, 409),
    ('credit', 'coursework', 0, 201),
])
def test_daily_limit_for_new_registration(client, existing_kind, new_kind, existing_count, expected):
    from datetime import date, time
    from app.main import app
    from app.core.database import get_db
    from app.models import Discipline, StudentDebt, DayRetake, Registration, TimeSlot
    gen = app.dependency_overrides[get_db]()
    db = next(gen)
    try:
        db.get(Registration, 1).status = 'cancelled'
        db.add_all([TimeSlot(id=2, para_number=2, start_time=time(11), end_time=time(12)),
                    TimeSlot(id=3, para_number=3, start_time=time(13), end_time=time(14))])
        for i in range(existing_count + 1):
            kind = new_kind if i == existing_count else existing_kind
            ident = 10 + i
            db.add(Discipline(id=ident, name=f'Discipline {ident}', assessment_type=kind))
            db.add(StudentDebt(id=ident, student_id=1, discipline_id=ident, semester_id=1, current_points=10, deadline=date(2026, 12, 20)))
            db.add(DayRetake(id=ident, discipline_id=ident, responsible_teacher_id=1, created_by=2, time_slot_id=i+1, date=date(2026, 12, 18), aud_number='A', projected_count=1, status='scheduled'))
            if i < existing_count:
                db.add(Registration(student_debt_id=ident, day_retake_id=ident, status='active'))
        db.commit()
    finally:
        gen.close()
    result = client.post(P, json={'student_debt_id': 10 + existing_count, 'day_retake_id': 10 + existing_count})
    assert result.status_code == expected, result.text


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


def test_transfer_to_day_with_another_retake_is_rejected(client):
    from app.main import app
    from app.core.database import get_db
    from app.models import Discipline, StudentDebt, DayRetake, Registration
    from datetime import date
    gen = app.dependency_overrides[get_db]()
    db = next(gen)
    try:
        db.add(Discipline(id=10, name='Credit', assessment_type='credit'))
        db.add(StudentDebt(id=10, student_id=1, discipline_id=10, semester_id=1, current_points=10, deadline=date(2026, 12, 20)))
        db.add(DayRetake(id=10, discipline_id=10, responsible_teacher_id=1, created_by=2, time_slot_id=1, date=date(2026, 12, 19), aud_number='A', projected_count=1, status='scheduled'))
        db.add(DayRetake(id=11, discipline_id=1, responsible_teacher_id=1, created_by=2, time_slot_id=1, date=date(2026, 12, 19), aud_number='A', projected_count=1, status='scheduled'))
        db.add(Registration(student_debt_id=10, day_retake_id=10, status='active'))
        db.commit()
    finally:
        gen.close()
    assert client.patch(P+'/1', json={'day_retake_id': 11}).status_code == 409
    assert next(item for item in client.get(P).json() if item['id'] == 1)['status'] == 'active'


def test_transfer_to_day_with_coursework_is_rejected(client):
    from app.main import app
    from app.core.database import get_db
    from app.models import Discipline, StudentDebt, DayRetake, Registration
    from datetime import date
    gen = app.dependency_overrides[get_db]()
    db = next(gen)
    try:
        db.add(Discipline(id=10, name='Coursework', assessment_type='coursework'))
        db.add(StudentDebt(id=10, student_id=1, discipline_id=10, semester_id=1, current_points=10, deadline=date(2026, 12, 20)))
        db.add(DayRetake(id=10, discipline_id=10, responsible_teacher_id=1, created_by=2, time_slot_id=1, date=date(2026, 12, 19), aud_number='A', projected_count=1, status='scheduled'))
        db.add(DayRetake(id=11, discipline_id=1, responsible_teacher_id=1, created_by=2, time_slot_id=1, date=date(2026, 12, 19), aud_number='A', projected_count=1, status='scheduled'))
        db.add(Registration(student_debt_id=10, day_retake_id=10, status='active'))
        db.commit()
    finally:
        gen.close()
    assert client.patch(P+'/1', json={'day_retake_id': 11}).status_code == 409
    assert next(item for item in client.get(P).json() if item['id'] == 1)['status'] == 'active'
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


def test_admission_threshold_and_deadline_match_recommendations(client):
    from datetime import date
    from app.main import app
    from app.core.database import get_db
    from app.models import DayRetake, Registration, StudentDebt
    gen = app.dependency_overrides[get_db]()
    try:
        db = next(gen)
        db.get(Registration, 1).status = 'cancelled'
        debt = db.get(StudentDebt, 1)
        debt.current_points = 9
        debt.deadline = date(2026, 12, 17)
        db.add(DayRetake(id=3, discipline_id=1, responsible_teacher_id=1, created_by=2,
                         time_slot_id=1, date=date(2026, 12, 18), aud_number='B',
                         projected_count=1, status='scheduled'))
        db.commit()
    finally:
        gen.close()
    recommendations = '/api/v1/student/recommendations?debt_ids=1'
    assert client.get(recommendations).status_code == 409
    assert client.post(P, json={'student_debt_id': 1, 'day_retake_id': 1}).status_code == 409
    gen = app.dependency_overrides[get_db]()
    try:
        db = next(gen)
        db.get(StudentDebt, 1).current_points = 10
        db.commit()
    finally:
        gen.close()
    result = client.get(recommendations)
    assert result.status_code == 200, result.text
    assert [item['retake']['id'] for item in result.json()['items']] == [1]
    assert client.post(P, json={'student_debt_id': 1, 'day_retake_id': 3}).status_code == 409
    assert client.post(P, json={'student_debt_id': 1, 'day_retake_id': 1}).status_code == 201


def test_registration_over_planned_capacity_is_allowed_with_warning(client):
    from app.api.dependencies import require_student
    from app.main import app
    from app.core.database import get_db
    from app.models import StudentDebt, User
    gen = app.dependency_overrides[get_db]()
    try:
        db = next(gen)
        db.get(StudentDebt, 2).current_points = 10
        db.commit()
    finally:
        gen.close()
    app.dependency_overrides[require_student] = lambda: User(id=3, role_id=1, full_name='Other', email='o@test.invalid')
    response = client.post(P, json={'student_debt_id': 2, 'day_retake_id': 1})
    assert response.status_code == 201, response.text
    assert response.json()['retake']['registered_count'] == 2
    assert response.json()['retake']['load_warning'] is True


def test_registration_history_uses_one_query(client):
    from sqlalchemy import event
    from app.api.v1.registrations import registrations
    from app.core.database import get_db
    from app.main import app
    from app.models import Registration, Student
    gen = app.dependency_overrides[get_db]()
    try:
        db = next(gen)
        db.add(Registration(student_debt_id=1, day_retake_id=2, status='archived'))
        db.commit()
        student = db.get(Student, 1)
        queries = []
        event.listen(db.connection(), 'before_cursor_execute', lambda *args: queries.append(args[2]))
        history = registrations(student, db)
        assert {item.day_retake_id for item in history} == {1, 2}
        assert len(queries) == 1
    finally:
        gen.close()
