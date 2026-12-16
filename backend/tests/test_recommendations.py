from test_student import client

def test_recommendations_keep(client):
    response=client.get('/api/v1/student/recommendations?debt_ids=1')
    assert response.status_code==200, response.text
    data=response.json()
    assert data['items'][0]['action']=='keep'
    assert data['items'][0]['retake']['id']==1
    assert data['total_weight']==19
    assert data['unassigned_debt_ids']==[]

def test_recommendations_transfer_and_ownership(client):
    response=client.get('/api/v1/student/recommendations?debt_ids=1&allow_transfer=true')
    assert response.status_code==200, response.text
    assert response.json()['items'][0]['action']=='keep'
    assert client.get('/api/v1/student/recommendations?debt_ids=2').status_code==404
    assert client.get('/api/v1/student/registrations').json()[0]['day_retake_id']==1


def test_recommendations_treat_coursework_like_exam(client):
    from datetime import date, time
    from app.main import app
    from app.core.database import get_db
    from app.models import DayRetake, Discipline, StudentDebt, TimeSlot
    gen = app.dependency_overrides[get_db]()
    try:
        db = next(gen)
        db.get(Discipline, 1).assessment_type = 'credit'
        db.add_all([TimeSlot(id=2, para_number=2, start_time=time(11), end_time=time(12)),
                    Discipline(id=3, name='Coursework', assessment_type='coursework'),
                    StudentDebt(id=3, student_id=1, discipline_id=3, semester_id=1,
                                current_points=10, deadline=date(2026, 12, 20)),
                    DayRetake(id=3, discipline_id=3, responsible_teacher_id=1, created_by=2,
                              time_slot_id=2, date=date(2026, 12, 17), aud_number='A',
                              projected_count=10, status='scheduled')])
        db.commit()
    finally:
        gen.close()
    response = client.get('/api/v1/student/recommendations?debt_ids=3')
    assert response.status_code == 200, response.text
    assert response.json()['items'] == []
    assert response.json()['unassigned_debt_ids'] == [3]


def test_recommendations_count_earlier_retake_on_same_day(client, monkeypatch):
    from datetime import date, datetime, time
    from zoneinfo import ZoneInfo
    from app.api.v1 import student
    from app.main import app
    from app.core.database import get_db
    from app.models import DayRetake, Discipline, StudentDebt, TimeSlot
    monkeypatch.setattr(student, 'moscow_now', lambda: datetime(2026, 12, 17, 10, 45, tzinfo=ZoneInfo('Europe/Moscow')))
    gen = app.dependency_overrides[get_db]()
    try:
        db = next(gen)
        db.add_all([TimeSlot(id=2, para_number=2, start_time=time(11), end_time=time(12)),
                    Discipline(id=3, name='Credit', assessment_type='credit'),
                    StudentDebt(id=3, student_id=1, discipline_id=3, semester_id=1,
                                current_points=10, deadline=date(2026, 12, 20)),
                    DayRetake(id=3, discipline_id=3, responsible_teacher_id=1, created_by=2,
                              time_slot_id=2, date=date(2026, 12, 17), aud_number='A',
                              projected_count=10, status='scheduled')])
        db.commit()
    finally:
        gen.close()
    response = client.get('/api/v1/student/recommendations?debt_ids=3')
    assert response.status_code == 200, response.text
    assert response.json()['items'] == []
    assert response.json()['unassigned_debt_ids'] == [3]

    payload = {'items': [{'student_debt_id': 3, 'day_retake_id': 3, 'expected_registration_id': None}]}
    applied = client.post('/api/v1/student/recommendations/apply', json=payload)
    assert applied.status_code == 409
    assert applied.json()['detail'] == 'Retake schedule conflict'


def test_optimizer_runs_without_a_checked_out_connection(client, monkeypatch):
    from app.api.v1 import recommendations
    from app.core.database import get_db
    from app.main import app
    from app.models import Student
    gen = app.dependency_overrides[get_db]()
    try:
        db = next(gen)
        optimize = recommendations.optimize

        def check_connection(*args):
            assert not db.in_transaction()
            return optimize(*args)

        monkeypatch.setattr(recommendations, 'optimize', check_connection)
        result = recommendations.recommendations([1], False, db.get(Student, 1), db)
        assert result['items'][0]['conflicting_discipline_name'] == 'Math'
        assert not db.in_transaction()
    finally:
        gen.close()
