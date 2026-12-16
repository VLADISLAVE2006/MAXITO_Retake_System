from datetime import date

from test_admin import admin_client
from app.core.database import get_db
from app.core.security import create_access_token
from app.main import app
from app.models import DayRetake, Registration, ScheduleLesson, StudentGroup


def headers(user_id):
    return {'Authorization': 'Bearer ' + create_access_token(user_id)}


def add_lessons():
    gen = app.dependency_overrides[get_db]()
    db = next(gen)
    db.add_all([
        ScheduleLesson(id=1, group_id=1, discipline_id=1, teacher_id=1, time_slot_id=1,
                       date=date(2026, 12, 17), aud_number='А-219 В-78', lesson_type='lecture'),
        ScheduleLesson(id=2, group_id=1, discipline_id=1, teacher_id=1, time_slot_id=1,
                       date=date(2026, 12, 18), aud_number='B', lesson_type='practice'),
    ])
    db.commit()
    gen.close()


def test_student_calendar_contains_own_registered_retakes_and_lessons(admin_client):
    add_lessons()
    response = admin_client.get('/api/v1/student/calendar', params={'date_from': '2026-12-17', 'date_to': '2026-12-17'}, headers=headers(2))
    assert response.status_code == 200, response.text
    body = response.json()
    assert (body['date_from'], body['date_to']) == ('2026-12-17', '2026-12-17')
    lesson, retake = body['events']
    assert (lesson['event_type'], lesson['lesson_type'], lesson['aud_number']) == ('lesson', 'lecture', 'А-219 В-78')
    assert (retake['event_type'], retake['student_debt_id'], retake['registration_id']) == ('retake', 1, 1)
    assert retake['lesson_conflict'] == 'lecture'
    assert 'building' not in lesson


def test_teacher_and_admin_calendar_include_lessons_and_own_retakes(admin_client):
    add_lessons()
    params = {'date_from': '2026-12-17', 'date_to': '2026-12-19'}
    teacher = admin_client.get('/api/v1/teacher/calendar', params=params, headers=headers(3))
    admin = admin_client.get('/api/v1/admin/teachers/1/calendar', params=params, headers=headers(1))
    assert teacher.status_code == admin.status_code == 200
    assert teacher.json() == admin.json()
    events = teacher.json()['events']
    assert [(e['event_type'], e['id']) for e in events] == [('lesson', 1), ('retake', 1), ('lesson', 2), ('retake', 3)]
    assert [e['blocks_retake'] for e in events] == [True, True, False, True]
    assert events[1]['registered_count'] == 1


def test_calendar_access_and_date_validation(admin_client):
    params = {'date_from': '2026-12-19', 'date_to': '2026-12-17'}
    assert admin_client.get('/api/v1/teacher/calendar', params=params, headers=headers(3)).status_code == 422
    assert admin_client.get('/api/v1/student/calendar', headers=headers(2)).status_code == 422
    assert admin_client.get('/api/v1/admin/teachers/999/calendar', params={'date_from': '2026-12-17', 'date_to': '2026-12-19'}, headers=headers(1)).status_code == 404
    assert admin_client.get('/api/v1/admin/teachers/1/calendar', params=params, headers=headers(2)).status_code == 403
    assert admin_client.get('/api/v1/student/calendar', params=params).status_code == 401


def test_student_calendar_excludes_cancelled_registrations_and_unrelated_retakes(admin_client):
    gen = app.dependency_overrides[get_db]()
    db = next(gen)
    db.get(Registration, 1).status = 'cancelled'
    db.get(DayRetake, 2).status = 'scheduled'
    db.commit()
    gen.close()
    response = admin_client.get('/api/v1/student/calendar',
                                params={'date_from': '2026-12-17', 'date_to': '2026-12-19'},
                                headers=headers(2))
    assert response.status_code == 200
    assert response.json()['events'] == []


def test_teacher_calendar_merges_shared_lecture_only_in_same_room(admin_client):
    add_lessons()
    gen = app.dependency_overrides[get_db]()
    try:
        db = next(gen)
        for group_id, room in [(2, 'А-219 В-78'), (3, 'C')]:
            db.add(StudentGroup(id=group_id, name=f'G{group_id}'))
            db.add(ScheduleLesson(group_id=group_id, discipline_id=1, teacher_id=1, time_slot_id=1,
                                  date=date(2026, 12, 17), aud_number=room, lesson_type='lecture'))
        db.commit()
    finally:
        gen.close()
    params = {'date_from': '2026-12-17', 'date_to': '2026-12-17'}
    for role, user_id in [('teacher', 3), ('admin/teachers/1', 1), ('student', 2)]:
        events = admin_client.get(f'/api/v1/{role}/calendar', params=params, headers=headers(user_id)).json()['events']
        lessons = [e for e in events if e['event_type'] == 'lesson']
        assert len(lessons) == (1 if role == 'student' else 2)
        assert lessons[0]['id'] == 1
        assert [g['id'] for g in lessons[0]['groups']] == ([1] if role == 'student' else [1, 2])
