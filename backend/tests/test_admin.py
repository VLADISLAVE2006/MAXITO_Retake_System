from datetime import date, datetime, time
from io import BytesIO
from xml.etree import ElementTree
from zipfile import ZipFile
from openpyxl import load_workbook
from zoneinfo import ZoneInfo

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from app.main import app
from app.core.database import Base, get_db
from app.core.security import create_access_token
from app.api.v1 import admin, teacher
from app.models import (Role, User, Teacher, Student, StudentGroup, Discipline,
                        ControlledDiscipline, StudentDebt, Semester, DayRetake, TimeSlot, Registration, ScheduleLesson)


@pytest.fixture
def admin_client(monkeypatch):
    engine = create_engine('sqlite://', connect_args={'check_same_thread': False}, poolclass=StaticPool)
    Base.metadata.create_all(engine)
    with Session(engine) as db:
        db.add_all([Role(id=1, code='admin', name='Admin'), Role(id=2, code='student', name='Student'),
                    Role(id=3, code='teacher', name='Teacher'),
                    User(id=1, role_id=1, full_name='Admin', email='a@example.invalid', password_hash='hash'),
                    User(id=2, role_id=2, full_name='Student', email='s@example.invalid', password_hash='hash'),
                    User(id=3, role_id=3, full_name='Teacher', email='t@example.invalid', password_hash='hash'),
                    User(id=4, role_id=3, full_name='Teacher 2', email='t2@example.invalid', password_hash='hash'),
                    StudentGroup(id=1, name='G1'), Student(id=1, user_id=2, group_id=1),
                    Teacher(id=1, user_id=3), Teacher(id=2, user_id=4),
                    Discipline(id=1, name='Math', assessment_type='exam'),
                    Discipline(id=2, name='History', assessment_type='credit'),
                    Discipline(id=3, name='No debts', assessment_type='credit'),
                    ControlledDiscipline(teacher_id=1, discipline_id=1),
                    ControlledDiscipline(teacher_id=2, discipline_id=1),
                    Semester(id=1, academic_year='2026/2027', course=1, semester=1),
                    Semester(id=2, academic_year='2026/2027', course=1, semester=2),
                    StudentDebt(id=1, student_id=1, discipline_id=1, semester_id=1, current_points=10, deadline=date(2026, 12, 31)),
                    StudentDebt(id=2, student_id=1, discipline_id=1, semester_id=2, current_points=10, deadline=date(2026, 12, 31)),
                    StudentDebt(id=3, student_id=1, discipline_id=2, semester_id=1, current_points=9, deadline=date(2026, 12, 31)),
                    TimeSlot(id=1, para_number=1, start_time=time(9), end_time=time(10, 30)),
                    DayRetake(id=1, discipline_id=1, responsible_teacher_id=1, created_by=3, time_slot_id=1,
                              date=date(2026, 12, 17), aud_number='A', projected_count=10, status='scheduled'),
                    DayRetake(id=2, discipline_id=2, responsible_teacher_id=2, created_by=4, time_slot_id=1,
                              date=date(2026, 12, 18), aud_number='A', projected_count=10, status='cancelled'),
                    DayRetake(id=3, discipline_id=3, responsible_teacher_id=1, created_by=3, time_slot_id=1,
                              date=date(2026, 12, 19), aud_number='A', projected_count=10, status='scheduled'),
                    Registration(id=1, student_debt_id=1, day_retake_id=1, status='active'),
                    Registration(id=2, student_debt_id=2, day_retake_id=1, status='cancelled')])
        db.commit()
    def override_db():
        with Session(engine) as db:
            yield db
    app.dependency_overrides[get_db] = override_db
    monkeypatch.setattr(admin, 'now_moscow', lambda: datetime(2026, 12, 13, 12, tzinfo=ZoneInfo('Europe/Moscow')))
    try:
        yield TestClient(app)
    finally:
        app.dependency_overrides.clear()
        engine.dispose()


def test_admin_dashboard_groups_disciplines_and_filters(admin_client):
    headers = {'Authorization': 'Bearer ' + create_access_token(1)}
    response = admin_client.get('/api/v1/admin/disciplines', headers=headers)
    assert response.status_code == 200, response.text
    body = response.json()
    assert body['statistics'] == {
        'total_disciplines': 2,
        'scheduled_disciplines': 1,
        'unscheduled_disciplines': 1,
        'total_students': 1,
        'upcoming_retakes': 2,
        'booked_debts': 1,
        'unbooked_debts': 1,
        'blocked_debts': 1,
    }
    items = {d['name']: d for d in body['disciplines']}
    assert set(items) == {'Math', 'History'}
    assert items['Math']['debtors_count'] == 1
    assert items['Math']['groups'] == ['G1']
    assert items['Math']['upcoming_retakes'] == 1
    assert items['Math']['status'] == 'scheduled'
    assert items['History']['status'] == 'not_scheduled'
    filtered = admin_client.get('/api/v1/admin/disciplines?status=not_scheduled', headers=headers).json()
    assert [d['name'] for d in filtered['disciplines']] == ['History']
    assert filtered['statistics'] == body['statistics']
    assert admin_client.get('/api/v1/admin/disciplines?status=other', headers=headers).status_code == 422


def test_admin_dashboard_requires_admin(admin_client):
    assert admin_client.get('/api/v1/admin/disciplines').status_code == 401
    for user_id in (2, 3):
        headers = {'Authorization': 'Bearer ' + create_access_token(user_id)}
        assert admin_client.get('/api/v1/admin/disciplines', headers=headers).status_code == 403


def test_admin_can_set_and_change_schedule_period(admin_client):
    path = '/api/v1/admin/schedule-period'
    headers = {'Authorization': 'Bearer ' + create_access_token(1)}
    assert admin_client.get(path, headers=headers).json() == {'start_date': None, 'end_date': None}
    period = {'start_date': '2026-12-13', 'end_date': '2026-12-20'}
    response = admin_client.put(path, headers=headers, json=period)
    assert response.status_code == 200, response.text
    assert response.json() == period
    updated = {'start_date': '2026-12-14', 'end_date': '2026-12-25'}
    assert admin_client.put(path, headers=headers, json=updated).json() == updated
    assert admin_client.get(path, headers=headers).json() == updated
    assert admin_client.put(path, headers=headers, json={'start_date': '2026-12-26', 'end_date': '2026-12-25'}).status_code == 422
    assert admin_client.get(path, headers=headers).json() == updated


def test_schedule_period_admin_access(admin_client):
    path = '/api/v1/admin/schedule-period'
    period = {'start_date': '2026-12-13', 'end_date': '2026-12-20'}
    assert admin_client.get(path).status_code == 401
    for user_id in (2, 3):
        headers = {'Authorization': 'Bearer ' + create_access_token(user_id)}
        assert admin_client.get(path, headers=headers).status_code == 403
        assert admin_client.put(path, headers=headers, json=period).status_code == 403


def test_teacher_creation_requires_active_period_but_edits_remain_available(admin_client, monkeypatch):
    admin_headers = {'Authorization': 'Bearer ' + create_access_token(1)}
    teacher_headers = {'Authorization': 'Bearer ' + create_access_token(3)}
    now = datetime(2026, 12, 13, 12, tzinfo=ZoneInfo('Europe/Moscow'))
    monkeypatch.setattr(teacher, 'now_moscow', lambda: now)
    period_path = '/api/v1/admin/schedule-period'
    teacher_period = '/api/v1/teacher/schedule-period'
    retakes = '/api/v1/teacher/retakes'
    data = {'discipline_id': 1, 'date': '2026-12-20', 'time_slot_id': 1,
            'aud_number': 'A', 'projected_count': 10}
    assert admin_client.get(teacher_period, headers=teacher_headers).json() == {'start_date': None, 'end_date': None}
    assert admin_client.post(retakes, headers=teacher_headers, json=data).status_code == 409
    period = {'start_date': '2026-12-14', 'end_date': '2026-12-15'}
    assert admin_client.put(period_path, headers=admin_headers, json=period).status_code == 200
    assert admin_client.get(teacher_period, headers=teacher_headers).json() == period
    assert admin_client.post(retakes, headers=teacher_headers, json=data).status_code == 409
    now = datetime(2026, 12, 14, 0, 0, tzinfo=ZoneInfo('Europe/Moscow'))
    first_day = admin_client.post(retakes, headers=teacher_headers, json={**data, 'date': '2026-12-22'})
    assert first_day.status_code == 201, first_day.text
    now = datetime(2026, 12, 15, 23, 59, tzinfo=ZoneInfo('Europe/Moscow'))
    response = admin_client.post(retakes, headers=teacher_headers, json=data)
    assert response.status_code == 201, response.text
    url = retakes + '/' + str(response.json()['id'])
    now = datetime(2026, 12, 16, 0, 0, tzinfo=ZoneInfo('Europe/Moscow'))
    assert admin_client.post(retakes, headers=teacher_headers, json={**data, 'date': '2026-12-21'}).status_code == 409
    assert admin_client.patch(url, headers=teacher_headers, json={'aud_number': 'B'}).status_code == 200
    assert admin_client.delete(url, headers=teacher_headers).status_code == 204
    assert admin_client.put(period_path, headers=admin_headers,
                            json={'start_date': '2026-12-14', 'end_date': '2026-12-17'}).status_code == 200
    assert admin_client.post(retakes, headers=teacher_headers, json={**data, 'date': '2026-12-21'}).status_code == 201
    assert admin_client.get(teacher_period, headers={'Authorization': 'Bearer ' + create_access_token(2)}).status_code == 403


def test_admin_discipline_detail_returns_debts_and_retakes(admin_client):
    headers = {'Authorization': 'Bearer ' + create_access_token(1)}
    response = admin_client.get('/api/v1/admin/disciplines/1', headers=headers)
    assert response.status_code == 200, response.text
    body = response.json()
    assert (body['id'], body['name'], body['assessment_type']) == (1, 'Math', 'exam')
    assert body['groups'] == ['G1']
    assert body['debtors_count'] == 1
    assert [(d['debt_id'], d['student_id'], d['full_name'], d['group_name'], d['current_points'])
            for d in body['debts']] == [(1, 1, 'Student', 'G1', 10), (2, 1, 'Student', 'G1', 10)]
    assert len(body['retakes']) == 1
    retake = body['retakes'][0]
    assert (retake['id'], retake['responsible_teacher_id'], retake['teacher_name']) == (1, 1, 'Teacher')
    assert (retake['date'], retake['aud_number'], retake['registered_count']) == ('2026-12-17', 'A', 1)
    assert retake['time_slot']['para_number'] == 1


def test_admin_discipline_detail_handles_empty_missing_and_access(admin_client):
    path = '/api/v1/admin/disciplines/'
    headers = {'Authorization': 'Bearer ' + create_access_token(1)}
    assert admin_client.get(path + '999', headers=headers).status_code == 404
    body = admin_client.get(path + '3', headers=headers).json()
    assert body['debtors_count'] == 0
    assert body['groups'] == [] and body['debts'] == []
    assert len(body['retakes']) == 1
    assert admin_client.get(path + '2', headers=headers).json()['retakes'][0]['status'] == 'cancelled'
    assert admin_client.get(path + '1').status_code == 401
    for user_id in (2, 3):
        assert admin_client.get(path + '1', headers={'Authorization': 'Bearer ' + create_access_token(user_id)}).status_code == 403


def test_admin_manages_retake_with_selected_teacher(admin_client, monkeypatch):
    monkeypatch.setattr(teacher, 'now_moscow', lambda: datetime(2026, 12, 13, 12, tzinfo=ZoneInfo('Europe/Moscow')))
    headers = {'Authorization': 'Bearer ' + create_access_token(1)}
    assert [t['id'] for t in admin_client.get('/api/v1/admin/disciplines/1/teachers', headers=headers).json()] == [1, 2]
    data = {'discipline_id': 1, 'responsible_teacher_id': 2, 'date': '2026-12-20',
            'time_slot_id': 1, 'aud_number': 'A', 'projected_count': 10}
    response = admin_client.post('/api/v1/admin/retakes', headers=headers, json=data)
    assert response.status_code == 201, response.text
    body = response.json()
    assert (body['responsible_teacher_id'], body['teacher_name'], body['created_by']) == (2, 'Teacher 2', 1)
    url = '/api/v1/admin/retakes/' + str(body['id'])
    response = admin_client.patch(url, headers=headers, json={'responsible_teacher_id': 1, 'aud_number': 'B'})
    assert response.status_code == 200, response.text
    assert (response.json()['responsible_teacher_id'], response.json()['aud_number']) == (1, 'B')
    assert admin_client.delete(url, headers=headers).status_code == 204
    assert admin_client.delete(url, headers=headers).status_code == 409


def test_admin_retake_validations_and_permissions(admin_client, monkeypatch):
    monkeypatch.setattr(teacher, 'now_moscow', lambda: datetime(2026, 12, 13, 12, tzinfo=ZoneInfo('Europe/Moscow')))
    headers = {'Authorization': 'Bearer ' + create_access_token(1)}
    path = '/api/v1/admin/retakes'
    data = {'discipline_id': 1, 'responsible_teacher_id': 1, 'date': '2026-12-17',
            'time_slot_id': 1, 'aud_number': 'A', 'projected_count': 10}
    assert admin_client.post(path, headers=headers, json=data).status_code == 409
    assert admin_client.post(path, headers=headers, json={**data, 'discipline_id': 2}).status_code in (404, 422)
    assert admin_client.post(path, headers=headers, json={**data, 'responsible_teacher_id': 999}).status_code in (404, 422)
    assert admin_client.patch(path + '/999', headers=headers, json={'aud_number': 'B'}).status_code == 404
    assert admin_client.delete(path + '/1', headers=headers).status_code == 204
    db_gen = app.dependency_overrides[get_db]()
    try:
        db = next(db_gen)
        assert db.get(Registration, 1).status.value == 'cancelled'
    finally:
        db_gen.close()
    assert admin_client.post(path, json=data).status_code == 401
    for user_id in (2, 3):
        unauthorized = {'Authorization': 'Bearer ' + create_access_token(user_id)}
        assert admin_client.post(path, headers=unauthorized, json=data).status_code == 403
        assert admin_client.patch(path + '/1', headers=unauthorized, json={'aud_number': 'B'}).status_code == 403
        assert admin_client.delete(path + '/1', headers=unauthorized).status_code == 403


def test_admin_move_respects_registered_student_daily_limit(admin_client, monkeypatch):
    monkeypatch.setattr(teacher, 'now_moscow', lambda: datetime(2026, 12, 13, 12, tzinfo=ZoneInfo('Europe/Moscow')))
    db_gen = app.dependency_overrides[get_db]()
    try:
        db = next(db_gen)
        db.get(DayRetake, 2).status = 'scheduled'
        db.add(Registration(id=3, student_debt_id=3, day_retake_id=2, status='active'))
        db.commit()
    finally:
        db_gen.close()
    headers = {'Authorization': 'Bearer ' + create_access_token(1)}
    response = admin_client.patch('/api/v1/admin/retakes/1', headers=headers, json={'date': '2026-12-18'})
    assert response.status_code == 409
    body = admin_client.get('/api/v1/admin/disciplines/1', headers=headers).json()
    assert body['retakes'][0]['date'] == '2026-12-17'


def test_admin_move_preserves_registration_and_checks_lecture(admin_client, monkeypatch):
    monkeypatch.setattr(teacher, 'now_moscow', lambda: datetime(2026, 12, 13, 12, tzinfo=ZoneInfo('Europe/Moscow')))
    db_gen = app.dependency_overrides[get_db]()
    try:
        db = next(db_gen)
        db.add(ScheduleLesson(group_id=1, discipline_id=1, teacher_id=1, time_slot_id=1,
                              date=date(2026, 12, 21), aud_number='A', lesson_type='lecture'))
        db.commit()
    finally:
        db_gen.close()
    headers = {'Authorization': 'Bearer ' + create_access_token(1)}
    url = '/api/v1/admin/retakes/1'
    assert admin_client.patch(url, headers=headers, json={'date': '2026-12-21'}).status_code == 409
    response = admin_client.patch(url, headers=headers, json={'date': '2026-12-20'})
    assert response.status_code == 200, response.text
    assert response.json()['registered_count'] == 1
    db_gen = app.dependency_overrides[get_db]()
    try:
        db = next(db_gen)
        assert db.get(Registration, 1).status.value == 'active'
    finally:
        db_gen.close()


def test_admin_calendar_filters_and_detail(admin_client):
    db_gen = app.dependency_overrides[get_db]()
    try:
        db = next(db_gen)
        db.add_all([StudentGroup(id=2, name='G2'),
                    User(id=5, role_id=2, full_name='Student 2', email='s2@example.invalid', password_hash='hash'),
                    Student(id=2, user_id=5, group_id=2),
                    StudentDebt(id=4, student_id=2, discipline_id=1, semester_id=1, current_points=12, deadline=date(2026, 12, 31)),
                    StudentDebt(id=5, student_id=2, discipline_id=1, semester_id=2, current_points=11, deadline=date(2026, 12, 31)),
                    DayRetake(id=4, discipline_id=1, responsible_teacher_id=2, created_by=4, time_slot_id=1,
                              date=date(2026, 12, 20), aud_number='B', projected_count=4, status='scheduled')])
        db.commit()
    finally:
        db_gen.close()
    headers = {'Authorization': 'Bearer ' + create_access_token(1)}
    path = '/api/v1/admin/retakes'
    response = admin_client.get(path, headers=headers)
    assert response.status_code == 200, response.text
    rows = response.json()
    assert [r['id'] for r in rows] == [1, 3, 4]
    assert (rows[0]['discipline_name'], rows[0]['assessment_type'], rows[0]['teacher_name']) == ('Math', 'exam', 'Teacher')
    assert rows[0]['registered_count'] == 1
    assert rows[0]['groups'] == [{'id': 1, 'name': 'G1'}, {'id': 2, 'name': 'G2'}]
    assert rows[1]['groups'] == []
    def ids(params):
        response = admin_client.get(path, params=params, headers=headers)
        assert response.status_code == 200, response.text
        return [r['id'] for r in response.json()]
    assert ids({'discipline_id': 1}) == [1, 4]
    assert ids({'teacher_id': 2}) == [4]
    assert ids({'group_id': 2}) == [1, 4]
    assert ids({'date_from': '2026-12-19', 'date_to': '2026-12-20'}) == [3, 4]
    assert ids({'discipline_id': 1, 'teacher_id': 2, 'group_id': 2, 'date_to': '2026-12-20'}) == [4]
    assert ids({'group_id': 999}) == []
    assert admin_client.get(path, params={'date_from': '2026-12-21', 'date_to': '2026-12-20'}, headers=headers).status_code == 422
    detail = admin_client.get(path + '/1', headers=headers)
    assert detail.status_code == 200
    assert detail.json() == rows[0]
    cancelled = admin_client.get(path + '/2', headers=headers)
    assert cancelled.status_code == 200 and cancelled.json()['status'] == 'cancelled'
    assert admin_client.get(path + '/999', headers=headers).status_code == 404


def test_admin_calendar_requires_admin(admin_client):
    for path in ('/api/v1/admin/retakes', '/api/v1/admin/retakes/1'):
        assert admin_client.get(path).status_code == 401
        for user_id in (2, 3):
            assert admin_client.get(path, headers={'Authorization': 'Bearer ' + create_access_token(user_id)}).status_code == 403


def test_admin_exports_only_non_archived_scheduled_retakes_as_xlsx(admin_client):
    db_gen = app.dependency_overrides[get_db]()
    try:
        db = next(db_gen)
        db.get(Discipline, 1).name = '=2+2'
        db.add(DayRetake(id=4, discipline_id=1, responsible_teacher_id=1, created_by=3, time_slot_id=1,
                         date=date(2026, 12, 13), aud_number='Archive', projected_count=10, status='scheduled'))
        db.commit()
    finally:
        db_gen.close()
    headers = {'Authorization': 'Bearer ' + create_access_token(1)}
    response = admin_client.get('/api/v1/admin/retakes/export.xlsx?teacher_id=999', headers=headers)
    assert response.status_code == 200, response.text
    assert response.headers['content-type'].startswith('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
    assert 'attachment' in response.headers['content-disposition']
    workbook = load_workbook(BytesIO(response.content), data_only=False)
    sheet = workbook.active
    assert sheet.title == 'ИП'
    assert sheet.max_row == 3
    assert [cell.value for cell in sheet[1]] == ['Институт', 'Кафедра', 'Дисциплина', 'Группы',
                                                'Форма контроля', 'Дата', 'Время с', 'Время по', 'Аудитория']
    assert (sheet['A2'].value, sheet['B2'].value) == ('ИРИП', 'Кафедра индустриального программирования')
    assert sheet['C2'].value == '=2+2' and sheet['C2'].data_type == 's'
    assert (sheet['D2'].value, sheet['E2'].value) == ('G1', 'Экзамен')
    assert sheet['F2'].value.date() == date(2026, 12, 17)
    assert (sheet['G2'].value, sheet['H2'].value, sheet['I2'].value) == (time(9), time(10, 30), 'A')
    with ZipFile(BytesIO(response.content)) as archive:
        sheet = ElementTree.fromstring(archive.read('xl/worksheets/sheet1.xml'))
    ns = {'x': 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'}
    rows = sheet.findall('.//x:sheetData/x:row', ns)
    assert len(rows) == 3
    cells = rows[1].findall('x:c', ns)
    values = [''.join(cell.itertext()) for cell in cells]
    assert '=2+2' in values and 'G1' in values
    assert 'Teacher' not in values
    assert all(cell.find('x:f', ns) is None for cell in cells)
    assert any('No debts' in ''.join(cell.itertext()) for cell in rows[2].findall('x:c', ns))


def test_export_requires_admin(admin_client):
    path = '/api/v1/admin/retakes/export.xlsx'
    assert admin_client.get(path).status_code == 401
    for user_id in (2, 3):
        assert admin_client.get(path, headers={'Authorization': 'Bearer ' + create_access_token(user_id)}).status_code == 403


def test_export_with_no_scheduled_retakes_contains_headers(admin_client):
    db_gen = app.dependency_overrides[get_db]()
    try:
        db = next(db_gen)
        for retake in db.query(DayRetake).all():
            retake.status = 'cancelled'
        db.commit()
    finally:
        db_gen.close()
    headers = {'Authorization': 'Bearer ' + create_access_token(1)}
    response = admin_client.get('/api/v1/admin/retakes/export.xlsx', headers=headers)
    assert response.status_code == 200
    sheet = load_workbook(BytesIO(response.content)).active
    assert sheet.max_row == 1 and sheet['A1'].value == 'Институт'


def test_retake_notifications_are_private_and_keep_change_history(admin_client, monkeypatch):
    monkeypatch.setattr(teacher, 'now_moscow', lambda: datetime(2026, 12, 13, 12, tzinfo=ZoneInfo('Europe/Moscow')))
    db_gen = app.dependency_overrides[get_db]()
    try:
        db = next(db_gen)
        db.add_all([User(id=5, role_id=2, full_name='Other', email='other@example.invalid', password_hash='hash'),
                    Student(id=2, user_id=5, group_id=1),
                    StudentDebt(id=4, student_id=2, discipline_id=1, semester_id=1, current_points=12, deadline=date(2026, 12, 31)),
                    Registration(id=3, student_debt_id=4, day_retake_id=1, status='cancelled')])
        db.commit()
    finally:
        db_gen.close()
    admin_headers = {'Authorization': 'Bearer ' + create_access_token(1)}
    student_headers = {'Authorization': 'Bearer ' + create_access_token(2)}
    other_headers = {'Authorization': 'Bearer ' + create_access_token(5)}
    inbox = '/api/v1/student/notifications'
    assert admin_client.get(inbox, headers=student_headers).json() == []
    assert admin_client.patch('/api/v1/admin/retakes/1', headers=admin_headers, json={'date': '2026-12-20', 'aud_number': 'B'}).status_code == 200
    messages = admin_client.get(inbox, headers=student_headers).json()
    assert len(messages) == 1
    message = messages[0]
    assert message['event_type'] == 'retake_changed' and message['is_read'] is False
    assert message['retake_id'] == 1
    assert message['before']['date'] == '2026-12-17' and message['after']['date'] == '2026-12-20'
    assert message['before']['aud_number'] == 'A' and message['after']['aud_number'] == 'B'
    assert message['after']['discipline_name'] == 'Math'
    assert admin_client.get(inbox, headers=other_headers).json() == []
    assert admin_client.patch(inbox + f"/{message['id']}/read", headers=other_headers).status_code == 404
    assert admin_client.patch(inbox + f"/{message['id']}/read", headers=student_headers).status_code == 200
    assert admin_client.get(inbox, params={'unread_only': 'true'}, headers=student_headers).json() == []
    assert admin_client.patch('/api/v1/admin/retakes/1', headers=admin_headers, json={'projected_count': 11}).status_code == 200
    assert admin_client.patch('/api/v1/admin/retakes/1', headers=admin_headers, json={'aud_number': 'B'}).status_code == 200
    assert len(admin_client.get(inbox, headers=student_headers).json()) == 1
    assert admin_client.delete('/api/v1/admin/retakes/1', headers=admin_headers).status_code == 204
    messages = admin_client.get(inbox, headers=student_headers).json()
    assert len(messages) == 2
    cancellation = next(item for item in messages if item['event_type'] == 'retake_cancelled')
    assert cancellation['before']['date'] == '2026-12-20' and cancellation['after'] is None
    assert admin_client.get(inbox, headers=other_headers).json() == []
    assert admin_client.get(inbox).status_code == 401
    assert admin_client.get(inbox, headers=admin_headers).status_code == 403


def test_teacher_replacement_notifies_each_registered_student_once(admin_client, monkeypatch):
    monkeypatch.setattr(teacher, 'now_moscow', lambda: datetime(2026, 12, 13, 12, tzinfo=ZoneInfo('Europe/Moscow')))
    db_gen = app.dependency_overrides[get_db]()
    try:
        db = next(db_gen)
        db.get(Registration, 2).status = 'active'
        db.add_all([User(id=5, role_id=2, full_name='Other', email='other@example.invalid', password_hash='hash'),
                    Student(id=2, user_id=5, group_id=1),
                    StudentDebt(id=4, student_id=2, discipline_id=1, semester_id=1, current_points=12, deadline=date(2026, 12, 31)),
                    Registration(id=3, student_debt_id=4, day_retake_id=1, status='active')])
        db.commit()
    finally:
        db_gen.close()
    teacher_headers = {'Authorization': 'Bearer ' + create_access_token(3)}
    response = admin_client.patch('/api/v1/teacher/retakes/1', headers=teacher_headers,
                                  json={'responsible_teacher_id': 2})
    assert response.status_code == 200, response.text
    for user_id in (2, 5):
        headers = {'Authorization': 'Bearer ' + create_access_token(user_id)}
        messages = admin_client.get('/api/v1/student/notifications', headers=headers).json()
        assert len(messages) == 1
        assert messages[0]['before']['teacher_name'] == 'Teacher'
        assert messages[0]['after']['teacher_name'] == 'Teacher 2'


def test_retake_change_rolls_back_if_notifications_fail(admin_client, monkeypatch):
    monkeypatch.setattr(teacher, 'now_moscow', lambda: datetime(2026, 12, 13, 12, tzinfo=ZoneInfo('Europe/Moscow')))
    def fail(*args):
        raise RuntimeError('notification failure')
    monkeypatch.setattr(teacher, 'notify_registered_students', fail)
    headers = {'Authorization': 'Bearer ' + create_access_token(1)}
    with pytest.raises(RuntimeError, match='notification failure'):
        admin_client.patch('/api/v1/admin/retakes/1', headers=headers, json={'date': '2026-12-20'})
    detail = admin_client.get('/api/v1/admin/retakes/1', headers=headers).json()
    assert detail['date'] == '2026-12-17'


def test_time_slot_change_notifies_but_rejected_change_does_not(admin_client, monkeypatch):
    monkeypatch.setattr(teacher, 'now_moscow', lambda: datetime(2026, 12, 13, 12, tzinfo=ZoneInfo('Europe/Moscow')))
    db_gen = app.dependency_overrides[get_db]()
    try:
        db = next(db_gen)
        db.add(TimeSlot(id=2, para_number=2, start_time=time(11), end_time=time(12, 30)))
        db.commit()
    finally:
        db_gen.close()
    admin_headers = {'Authorization': 'Bearer ' + create_access_token(1)}
    student_headers = {'Authorization': 'Bearer ' + create_access_token(2)}
    path = '/api/v1/admin/retakes/1'
    assert admin_client.patch(path, headers=admin_headers, json={'date': '2026-12-12'}).status_code == 409
    assert admin_client.get('/api/v1/student/notifications', headers=student_headers).json() == []
    response = admin_client.patch(path, headers=admin_headers, json={'time_slot_id': 2})
    assert response.status_code == 200, response.text
    message = admin_client.get('/api/v1/student/notifications', headers=student_headers).json()[0]
    assert message['before']['start_time'] == '09:00:00'
    assert message['after']['start_time'] == '11:00:00'


def test_new_retake_notifies_all_debtors_once_and_read_all_is_private(admin_client, monkeypatch):
    monkeypatch.setattr(teacher, 'now_moscow', lambda: datetime(2026, 12, 13, 12, tzinfo=ZoneInfo('Europe/Moscow')))
    db_gen = app.dependency_overrides[get_db]()
    try:
        db = next(db_gen)
        db.add_all([User(id=5, role_id=2, full_name='Low points', email='low@example.invalid', password_hash='hash'),
                    User(id=6, role_id=2, full_name='Other debt', email='other2@example.invalid', password_hash='hash'),
                    Student(id=2, user_id=5, group_id=1), Student(id=3, user_id=6, group_id=1),
                    StudentDebt(id=4, student_id=2, discipline_id=1, semester_id=1, current_points=2, deadline=date(2026, 12, 1)),
                    StudentDebt(id=5, student_id=3, discipline_id=2, semester_id=1, current_points=10, deadline=date(2026, 12, 31))])
        db.commit()
    finally:
        db_gen.close()
    admin_headers = {'Authorization': 'Bearer ' + create_access_token(1)}
    inbox = '/api/v1/student/notifications'
    data = {'discipline_id': 1, 'responsible_teacher_id': 1, 'date': '2026-12-20',
            'time_slot_id': 1, 'aud_number': 'A-219', 'projected_count': 10}
    response = admin_client.post('/api/v1/admin/retakes', headers=admin_headers, json=data)
    assert response.status_code == 201, response.text
    for user_id in (2, 5):
        headers = {'Authorization': 'Bearer ' + create_access_token(user_id)}
        messages = admin_client.get(inbox, headers=headers).json()
        assert len(messages) == 1
        assert messages[0]['event_type'] == 'retake_created'
        assert messages[0]['before'] is None
        assert messages[0]['after']['date'] == '2026-12-20'
    other_headers = {'Authorization': 'Bearer ' + create_access_token(6)}
    assert admin_client.get(inbox, headers=other_headers).json() == []
    student_headers = {'Authorization': 'Bearer ' + create_access_token(2)}
    assert admin_client.post(inbox + '/read-all', headers=student_headers).json() == {'updated_count': 1}
    assert admin_client.post(inbox + '/read-all', headers=student_headers).json() == {'updated_count': 0}
    assert admin_client.get(inbox, params={'unread_only': 'true'}, headers=student_headers).json() == []
    low_headers = {'Authorization': 'Bearer ' + create_access_token(5)}
    assert len(admin_client.get(inbox, params={'unread_only': 'true'}, headers=low_headers).json()) == 1
    assert admin_client.post(inbox + '/read-all').status_code == 401
    assert admin_client.post(inbox + '/read-all', headers=admin_headers).status_code == 403


def test_retake_creation_rolls_back_if_notifications_fail(admin_client, monkeypatch):
    monkeypatch.setattr(teacher, 'now_moscow', lambda: datetime(2026, 12, 13, 12, tzinfo=ZoneInfo('Europe/Moscow')))
    def fail(*args):
        raise RuntimeError('notification failure')
    monkeypatch.setattr(teacher, 'notify_debtors', fail, raising=False)
    headers = {'Authorization': 'Bearer ' + create_access_token(1)}
    data = {'discipline_id': 1, 'responsible_teacher_id': 1, 'date': '2026-12-20',
            'time_slot_id': 1, 'aud_number': 'A', 'projected_count': 10}
    with pytest.raises(RuntimeError, match='notification failure'):
        admin_client.post('/api/v1/admin/retakes', headers=headers, json=data)
    items = admin_client.get('/api/v1/admin/disciplines/1', headers=headers).json()['retakes']
    assert [item['id'] for item in items] == [1]


def test_teacher_creating_retake_notifies_debtors(admin_client, monkeypatch):
    monkeypatch.setattr(teacher, 'now_moscow', lambda: datetime(2026, 12, 13, 12, tzinfo=ZoneInfo('Europe/Moscow')))
    admin_headers = {'Authorization': 'Bearer ' + create_access_token(1)}
    teacher_headers = {'Authorization': 'Bearer ' + create_access_token(3)}
    student_headers = {'Authorization': 'Bearer ' + create_access_token(2)}
    assert admin_client.put('/api/v1/admin/schedule-period', headers=admin_headers,
                            json={'start_date': '2026-12-01', 'end_date': '2026-12-31'}).status_code == 200
    result = admin_client.post('/api/v1/teacher/retakes', headers=teacher_headers,
                               json={'discipline_id': 1, 'date': '2026-12-20', 'time_slot_id': 1,
                                     'aud_number': 'A', 'projected_count': 10})
    assert result.status_code == 201, result.text
    messages = admin_client.get('/api/v1/student/notifications', headers=student_headers).json()
    assert len(messages) == 1 and messages[0]['event_type'] == 'retake_created'


def test_admin_manages_retake_without_discipline_assignment(admin_client, monkeypatch):
    monkeypatch.setattr(teacher, 'now_moscow', admin.now_moscow)
    headers = {'Authorization': 'Bearer ' + create_access_token(1)}
    path = '/api/v1/admin/retakes/3'
    assert admin_client.get(path + '/participants', headers=headers).json() == []
    assert admin_client.patch(path, headers=headers, json={'responsible_teacher_id': 2}).status_code == 404
    response = admin_client.patch(path, headers=headers, json={'aud_number': 'B'})
    assert response.status_code == 200, response.text
    assert response.json()['aud_number'] == 'B'
    assert admin_client.delete(path, headers=headers).status_code == 204


def test_elapsed_roster_survives_archival(admin_client, monkeypatch):
    now = lambda: datetime(2026, 12, 17, 10, 30, tzinfo=ZoneInfo('Europe/Moscow'))
    monkeypatch.setattr(teacher, 'now_moscow', now)
    monkeypatch.setattr(admin, 'now_moscow', now)
    headers = {'Authorization': 'Bearer ' + create_access_token(1)}
    path = '/api/v1/admin/retakes/1'

    def check_roster():
        rows = admin_client.get(path + '/participants', headers=headers).json()
        assert {p['registration_id']: p['status'] for p in rows} == {1: 'archived', 2: 'cancelled'}
        assert admin_client.get(path, headers=headers).json()['registered_count'] == 1

    check_roster()
    gen = app.dependency_overrides[get_db]()
    try:
        db = next(gen)
        db.get(Registration, 1).status = 'archived'
        db.commit()
    finally:
        gen.close()
    check_roster()
