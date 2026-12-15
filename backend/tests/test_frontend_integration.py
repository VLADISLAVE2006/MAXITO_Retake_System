"""Regression tests for the agreed frontend API additions."""
from contextlib import contextmanager
from datetime import date, datetime, time
from zoneinfo import ZoneInfo

import pytest
from test_admin import admin_client
from test_student import client
from app.main import app
from app.core.database import get_db
from app.core.security import create_access_token
from app.api.v1 import admin, student
from app.models import DayRetake, Discipline, Registration, ScheduleLesson, Semester, StudentDebt, TimeSlot


def auth(user_id):
    return {'Authorization': 'Bearer ' + create_access_token(user_id)}


@contextmanager
def database():
    gen = app.dependency_overrides[get_db]()
    try:
        db = next(gen)
        yield db
        db.commit()
    finally:
        gen.close()


def get(client, path, user_id=None, **kwargs):
    response = client.get(path, headers=auth(user_id) if user_id else {}, **kwargs)
    assert response.status_code == 200, response.text
    return response.json()


def test_dm01_participants(admin_client):
    path = '/api/v1/admin/retakes/1/participants'
    rows = get(admin_client, path, 1)
    assert {r['registration_id']: r['status'] for r in rows} == {1: 'active', 2: 'cancelled'}
    assert all(r['student_id'] == 1 and r['full_name'] == 'Student' and r['group_name'] == 'G1' for r in rows)
    assert {r['debt_id'] for r in rows} == {1, 2}
    assert admin_client.get(path).status_code == 401
    for uid in (2, 3):
        assert admin_client.get(path, headers=auth(uid)).status_code == 403
    assert admin_client.get('/api/v1/admin/retakes/999/participants', headers=auth(1)).status_code == 404


def test_dm02_active_registration_priority_even_after_retake(admin_client):
    with database() as db:
        db.get(DayRetake, 1).date = date(2026, 12, 12)
        db.get(StudentDebt, 1).current_points = 9
        db.get(StudentDebt, 2).deadline = date(2026, 12, 12)
    stats = get(admin_client, '/api/v1/admin/disciplines', 1)['statistics']
    assert [stats[k] for k in ('booked_debts', 'unbooked_debts', 'blocked_debts')] == [1, 1, 1]


def test_dm03_semesters_and_sdo(admin_client):
    path = '/api/v1/admin/disciplines/1'
    assert get(admin_client, path, 1)['sdo_url'] is None
    with database() as db:
        db.get(Semester, 2).course = 2
        db.get(Discipline, 1).sdo_url = 'https://sdo.example.invalid/course/1'
    body = get(admin_client, path, 1)
    assert body['semesters'] == [1, 4]
    assert body['sdo_url'] == 'https://sdo.example.invalid/course/1'
    assert 'closed_debts' not in body


@pytest.mark.parametrize('day,hour,elapsed,editable', [(16,9,False,True),(16,10,False,False),(17,11,True,False)])
def test_dm05_permissions(admin_client, monkeypatch, day, hour, elapsed, editable):
    monkeypatch.setattr(admin, 'now_moscow', lambda: datetime(2026,12,day,hour,tzinfo=ZoneInfo('Europe/Moscow')))
    detail = get(admin_client, '/api/v1/admin/retakes/1', 1)
    row = next(r for r in get(admin_client, '/api/v1/admin/retakes', 1) if r['id'] == 1)
    for item in (detail, row):
        assert item['elapsed'] is elapsed
        assert item['can_edit'] is editable
        assert item['can_cancel'] is editable
        assert datetime.fromisoformat(item['edit_deadline']) == datetime(2026,12,16,9,tzinfo=ZoneInfo('Europe/Moscow'))


@pytest.mark.parametrize('mode', ['overlap', 'gap', 'outside'])
def test_dm07_recommendation_context(client, mode):
    if mode != 'overlap':
        with database() as db:
            db.add_all([TimeSlot(id=2, para_number=2, start_time=time(11), end_time=time(12)), TimeSlot(id=3, para_number=3, start_time=time(13), end_time=time(14))])
            db.flush()
            db.get(DayRetake, 1).time_slot_id = 2
            if mode == 'gap':
                db.add(ScheduleLesson(group_id=1, discipline_id=1, teacher_id=1, time_slot_id=3, date=date(2026,12,17), aud_number='B', lesson_type='practice'))
    item = get(client, '/api/v1/student/recommendations?debt_ids=1')['items'][0]
    assert item['action'] == 'keep'
    assert item['has_gap'] is (mode == 'gap')
    assert item['conflicting_discipline_name'] == ('Math' if mode == 'overlap' else None)
    assert 'building_conflict' not in item


RANGE = {'date_from': '2026-12-17', 'date_to': '2026-12-17'}
PATHS = [('/api/v1/student/calendar', 2), ('/api/v1/teacher/calendar', 3), ('/api/v1/admin/teachers/1/calendar', 1)]


@pytest.mark.parametrize('path,uid', PATHS)
def test_dm09_calendar_contract(admin_client, monkeypatch, path, uid):
    monkeypatch.setattr(student, 'moscow_now', lambda: datetime(2026,12,13,12,tzinfo=ZoneInfo('Europe/Moscow')))
    with database() as db:
        db.add(ScheduleLesson(id=1, group_id=1, discipline_id=2, teacher_id=1, time_slot_id=1, date=date(2026,12,17), aud_number='B', lesson_type='lecture'))
    body = get(admin_client, path, uid, params=RANGE)
    assert {k: body[k] for k in RANGE} == RANGE
    assert len(body['events']) == 2
    lesson, retake = body['events']
    assert lesson['event_type'] == 'lesson' and retake['event_type'] == 'retake'
    assert lesson['lesson_type'] == 'lecture' and lesson['blocks_retake'] is (uid != 2)
    assert retake['lesson_type'] is None and retake['assessment_type'] == 'exam'
    assert retake['blocks_retake'] is True
    assert retake['registered_count'] == 1 and retake['projected_count'] == 10
    for event in (lesson, retake):
        assert event['date'] == RANGE['date_from']
        assert event['teacher_id'] == 1 and event['teacher_name'] == 'Teacher'
        assert event['groups'] == [{'id': 1, 'name': 'G1'}]
        assert event['time_slot'] == {'id': 1, 'para_number': 1, 'start_time': '09:00:00', 'end_time': '10:30:00'}
        assert 'building' not in event
    if uid == 2:
        assert (retake['student_debt_id'], retake['registration_id'], retake['registration_status'], retake['lesson_conflict']) == (1, 1, 'active', 'lecture')
    else:
        assert retake.get('registration_id') is None
    assert get(admin_client, path, uid, params={'date_from':'2026-12-18','date_to':'2026-12-18'})['events'] == []


@pytest.mark.parametrize('path,uid', PATHS)
def test_dm09_validation_and_roles(admin_client, path, uid):
    assert admin_client.get(path, params=RANGE).status_code == 401
    for other in {1,2,3} - {uid}:
        assert admin_client.get(path, params=RANGE, headers=auth(other)).status_code == 403
    for params in ({}, {'date_from':'bad','date_to':'2026-12-17'}, {'date_from':'2026-12-18','date_to':'2026-12-17'}):
        assert admin_client.get(path, params=params, headers=auth(uid)).status_code == 422


def test_dm09_teacher_practice_and_unknown_teacher(admin_client):
    with database() as db:
        db.add(ScheduleLesson(group_id=1, discipline_id=2, teacher_id=1, time_slot_id=1, date=date(2026,12,17), aud_number='B', lesson_type='practice'))
    teacher_events = get(admin_client, PATHS[1][0], 3, params=RANGE)['events']
    assert teacher_events == get(admin_client, PATHS[2][0], 1, params=RANGE)['events']
    assert next(e for e in teacher_events if e['event_type']=='lesson')['blocks_retake'] is False
    assert admin_client.get('/api/v1/admin/teachers/999/calendar', headers=auth(1), params=RANGE).status_code == 404
