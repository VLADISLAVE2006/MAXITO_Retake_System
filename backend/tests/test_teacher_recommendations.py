from datetime import date, time

from test_teacher import client, next_db
from test_admin import admin_client
from app.core.security import create_access_token
from app.models import (ControlledDiscipline, DayRetake, Discipline, Role, Semester, Student,
                        StudentDebt, StudentGroup, TimeSlot, User)


def build_example():
    with next_db() as db:
        db.get(Discipline, 1).assessment_type = 'credit'
        db.add_all([Role(id=2, code='student', name='Student'), StudentGroup(id=1, name='G'),
                    Semester(id=1, academic_year='2026/2027', course=1, semester=1),
                    Semester(id=2, academic_year='2026/2027', course=1, semester=2)])
        for i in range(1, 7):
            db.add_all([User(id=100+i, role_id=2, full_name=f'Student {i}', email=f's{i}@test.invalid'),
                        Student(id=i, user_id=100+i, group_id=1),
                        StudentDebt(id=i, student_id=i, discipline_id=1, semester_id=1,
                                    current_points=5 if i == 6 else 10, deadline=date(2026, 12, 20))])
        db.add(StudentDebt(id=7, student_id=1, discipline_id=1, semester_id=2,
                           current_points=11, deadline=date(2026, 12, 21)))
        for i in range(2, 7):
            db.add(TimeSlot(id=i, para_number=i, start_time=time(i+8), end_time=time(i+8, 30)))
        for ident, name, kind in [(3, 'Physics', 'credit'), (4, 'History', 'credit'),
                                  (5, 'Programming', 'exam'), (6, 'English', 'credit')]:
            db.add(Discipline(id=ident, name=name, assessment_type=kind))
        for ident, student_id, discipline_id in [(10, 2, 3), (11, 3, 3), (12, 3, 4),
                                                (13, 4, 5), (14, 5, 6)]:
            db.add(StudentDebt(id=ident, student_id=student_id, discipline_id=discipline_id,
                               semester_id=1, current_points=0, deadline=date(2026, 12, 1)))
        for ident, discipline_id, slot, status in [(1, 3, 3, 'scheduled'), (2, 3, 5, 'scheduled'),
                                                   (3, 4, 2, 'scheduled'), (4, 5, 6, 'scheduled'),
                                                   (5, 6, 3, 'scheduled'), (6, 1, 3, 'scheduled'),
                                                   (7, 4, 3, 'cancelled')]:
            db.add(DayRetake(id=ident, discipline_id=discipline_id, responsible_teacher_id=1, created_by=1,
                             time_slot_id=slot, date=date(2026, 12, 20), aud_number='A',
                             projected_count=1, status=status))
        db.commit()


def test_recommendations_credit_and_exclusive_assessments(client):
    build_example()
    params = {'discipline_id': 1, 'date': '2026-12-20', 'time_slot_id': 3}
    response = client.get('/api/v1/teacher/recommendations', params=params)
    assert response.status_code == 200, response.text
    assert response.json() == {'total_debtors': 5, 'available_debtors': 2, 'unavailable_debtors': 3,
                               'availability_percentage': 40.0,
                               'conflict_reasons': {'exam_conflict': 1, 'daily_limit_conflict': 1,
                                                    'time_slot_conflict': 1}}
    for kind in ('exam', 'coursework'):
        with next_db() as db:
            db.get(Discipline, 1).assessment_type = kind
            db.commit()
        result = client.get('/api/v1/teacher/recommendations', params=params).json()
        assert (result['total_debtors'], result['available_debtors'], result['unavailable_debtors']) == (5, 1, 4)
        assert result['availability_percentage'] == 20.0
        assert result['conflict_reasons']['exam_conflict'] == 4


def test_recommendations_empty_and_accessible_inputs(client):
    path = '/api/v1/teacher/recommendations'
    params = {'discipline_id': 1, 'date': '2026-12-20', 'time_slot_id': 1}
    body = client.get(path, params=params).json()
    assert body['total_debtors'] == 0 and body['availability_percentage'] == 0.0
    assert client.get(path, params={**params, 'discipline_id': 2}).status_code == 404
    assert client.get(path, params={**params, 'discipline_id': 999}).status_code == 404
    assert client.get(path, params={**params, 'time_slot_id': 999}).status_code == 404
    assert client.get(path, params={**params, 'date': 'invalid'}).status_code == 422


def test_recommendations_require_teacher_role(admin_client):
    path = '/api/v1/teacher/recommendations?discipline_id=1&date=2026-12-20&time_slot_id=1'
    assert admin_client.get(path).status_code == 401
    for user_id in (1, 2):
        assert admin_client.get(path, headers={'Authorization': 'Bearer ' + create_access_token(user_id)}).status_code == 403


def test_distinct_semester_debts_count_separately_and_cancelled_retakes_are_ignored(client):
    build_example()
    with next_db() as db:
        db.add(StudentDebt(id=15, student_id=2, discipline_id=3, semester_id=2,
                           current_points=0, deadline=date(2026, 12, 1)))
        db.get(DayRetake, 5).status = 'cancelled'
        db.add(DayRetake(id=8, discipline_id=3, responsible_teacher_id=1, created_by=1,
                         time_slot_id=5, date=date(2026, 12, 20), aud_number='A',
                         projected_count=1, status='scheduled'))
        db.add_all([User(id=107, role_id=2, full_name='Expired', email='expired@test.invalid'),
                    Student(id=7, user_id=107, group_id=1),
                    StudentDebt(id=16, student_id=7, discipline_id=1, semester_id=1,
                                current_points=10, deadline=date(2026, 12, 19))])
        db.commit()
    response = client.get('/api/v1/teacher/recommendations', params={
        'discipline_id': 1, 'date': '2026-12-20', 'time_slot_id': 3})
    assert response.status_code == 200, response.text
    body = response.json()
    assert (body['total_debtors'], body['available_debtors'], body['unavailable_debtors']) == (5, 2, 3)
    assert body['conflict_reasons'] == {'exam_conflict': 1, 'daily_limit_conflict': 2, 'time_slot_conflict': 0}


def test_overlapping_reasons_count_student_once(client):
    build_example()
    with next_db() as db:
        db.get(DayRetake, 4).time_slot_id = 3
        db.commit()
    response = client.get('/api/v1/teacher/recommendations', params={
        'discipline_id': 1, 'date': '2026-12-20', 'time_slot_id': 3})
    body = response.json()
    assert body['unavailable_debtors'] == 3
    assert body['conflict_reasons'] == {'exam_conflict': 1, 'daily_limit_conflict': 1, 'time_slot_conflict': 2}
from test_teacher import client, next_db
from app.models import Student, StudentGroup, StudentDebt, Semester, DayRetake, TimeSlot


def test_availability(client):
    url = '/api/v1/teacher/recommendations?discipline_id=1&date=2026-12-17&time_slot_id=1'
    assert client.get(url).json()['availability_percentage'] == 0
    assert client.get(url.replace('discipline_id=1','discipline_id=2')).status_code == 404
    with next_db() as db:
        db.add_all([StudentGroup(id=1,name='G'), Semester(id=1,academic_year='2026/2027',course=1,semester=1),
                    Student(id=1,user_id=1,group_id=1),
                    StudentDebt(student_id=1,discipline_id=1,semester_id=1,current_points=10,deadline=date(2026,12,20)),
                    StudentDebt(student_id=1,discipline_id=2,semester_id=1,current_points=5,deadline=date(2026,12,20)),
                    TimeSlot(id=2,para_number=2,start_time=time(10,40),end_time=time(12,10)),
                    DayRetake(id=1,discipline_id=2,responsible_teacher_id=1,created_by=1,time_slot_id=2,date=date(2026,12,17),aud_number='A',projected_count=10,status='scheduled')])
        db.commit()
    result = client.get(url).json()
    assert result['total_debtors'] == 1
    assert result['unavailable_debtors'] == 1
    with next_db() as db:
        db.get(DayRetake,1).status = 'cancelled'
        db.commit()
    assert client.get(url).json()['availability_percentage'] == 100
