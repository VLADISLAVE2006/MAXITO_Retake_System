from datetime import datetime
from zoneinfo import ZoneInfo

import pytest
from test_admin import admin_client
from app.api.v1 import teacher
from app.core.security import create_access_token


def auth(user_id):
    return {'Authorization': 'Bearer ' + create_access_token(user_id)}


def freeze(monkeypatch):
    monkeypatch.setattr(teacher, 'now_moscow', lambda: datetime(2026, 12, 13, 12, tzinfo=ZoneInfo('Europe/Moscow')))


def test_admin_creation_changes_cancellation_and_reading(admin_client, monkeypatch):
    freeze(monkeypatch)
    inbox = '/api/v1/teacher/notifications'
    created = admin_client.post('/api/v1/admin/retakes', headers=auth(1), json={
        'discipline_id': 1, 'responsible_teacher_id': 1, 'date': '2026-12-20',
        'time_slot_id': 1, 'aud_number': 'A-219', 'projected_count': 10})
    assert created.status_code == 201, created.text
    retake_id = created.json()['id']
    notices = admin_client.get(inbox, headers=auth(3)).json()
    assert len(notices) == 1 and notices[0]['event_type'] == 'retake_created'
    notice_id = notices[0]['id']
    assert admin_client.patch(f'{inbox}/{notice_id}/read', headers=auth(4)).status_code == 404
    assert admin_client.patch(f'{inbox}/{notice_id}/read', headers=auth(3)).json()['is_read'] is True
    assert admin_client.get(inbox, params={'unread_only': 'true'}, headers=auth(3)).json() == []
    assert admin_client.patch(f'/api/v1/admin/retakes/{retake_id}', headers=auth(1), json={'aud_number': 'B-10'}).status_code == 200
    assert admin_client.delete(f'/api/v1/admin/retakes/{retake_id}', headers=auth(1)).status_code == 204
    messages = admin_client.get(inbox, headers=auth(3)).json()
    assert [m['event_type'] for m in messages] == ['retake_cancelled', 'retake_changed', 'retake_created']
    assert admin_client.post(inbox + '/read-all', headers=auth(3)).json()['updated_count'] == 2
    assert admin_client.get(inbox, params={'unread_only': 'true'}, headers=auth(3)).json() == []
    assert admin_client.get(inbox, headers=auth(2)).status_code == 403
    assert admin_client.get(inbox).status_code == 401


def test_teacher_replacement_notifies_both_without_notifying_actor(admin_client, monkeypatch):
    freeze(monkeypatch)
    response = admin_client.patch('/api/v1/teacher/retakes/1', headers=auth(3), json={'responsible_teacher_id': 2})
    assert response.status_code == 200, response.text
    old = admin_client.get('/api/v1/teacher/notifications', headers=auth(3)).json()
    new = admin_client.get('/api/v1/teacher/notifications', headers=auth(4)).json()
    assert old == []
    assert len(new) == 1 and new[0]['event_type'] == 'retake_changed'
    assert new[0]['before']['responsible_teacher_id'] == 1
    assert new[0]['after']['responsible_teacher_id'] == 2


def test_admin_replacement_notifies_old_and_new_teachers(admin_client, monkeypatch):
    freeze(monkeypatch)
    result = admin_client.patch('/api/v1/admin/retakes/1', headers=auth(1), json={'responsible_teacher_id': 2})
    assert result.status_code == 200, result.text
    for user in (3, 4):
        notices = admin_client.get('/api/v1/teacher/notifications', headers=auth(user)).json()
        assert len(notices) == 1 and notices[0]['event_type'] == 'retake_changed'


def test_own_actions_and_unchanged_values_do_not_notify_teacher(admin_client, monkeypatch):
    freeze(monkeypatch)
    result = admin_client.patch('/api/v1/teacher/retakes/1', headers=auth(3), json={'aud_number': 'B'})
    assert result.status_code == 200
    result = admin_client.patch('/api/v1/admin/retakes/1', headers=auth(1), json={'aud_number': 'B'})
    assert result.status_code == 200
    assert admin_client.get('/api/v1/teacher/notifications', headers=auth(3)).json() == []


def test_failed_teacher_notification_rolls_back_retake_change(admin_client, monkeypatch):
    freeze(monkeypatch)
    def fail(*args):
        raise RuntimeError('teacher notification failure')
    monkeypatch.setattr(teacher, 'notify_teachers', fail)
    with pytest.raises(RuntimeError, match='teacher notification failure'):
        admin_client.patch('/api/v1/admin/retakes/1', headers=auth(1), json={'aud_number': 'B'})
    response = admin_client.get('/api/v1/admin/retakes/1', headers=auth(1))
    assert response.json()['aud_number'] == 'A'
    assert admin_client.get('/api/v1/student/notifications', headers=auth(2)).json() == []
