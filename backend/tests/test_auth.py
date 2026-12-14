from unittest.mock import Mock
from fastapi import FastAPI, Depends
from fastapi.testclient import TestClient
from app.main import app
from app.core.database import get_db
from app.core.security import hash_password
from app.api.dependencies import require_teacher
from app.models import User, Role
from app.models.enums import RoleCode


def test_auth_flow():
    user = User(id=1, role_id=1, full_name='Demo', email='demo@example.invalid', password_hash=hash_password('correct'))
    role = Role(id=1, code=RoleCode.student, name='Student')
    db = Mock()
    db.scalar.return_value = user
    db.get.side_effect = lambda model, key: user if model is User and key == 1 else role if model is Role and key == 1 else None
    app.dependency_overrides[get_db] = lambda: db
    try:
        client = TestClient(app)
        assert client.get('/api/v1/auth/me').status_code == 401
        assert client.post('/api/v1/auth/login', json={'email': user.email, 'password': 'wrong'}).status_code == 401
        response = client.post('/api/v1/auth/login', json={'email': user.email, 'password': 'correct'})
        assert response.status_code == 200
        headers = {'Authorization': 'Bearer ' + response.json()['access_token']}
        assert client.get('/api/v1/auth/me', headers=headers).json() == {'id': 1, 'full_name': 'Demo', 'email': user.email, 'role': 'student'}
        assert client.get('/api/v1/auth/me', headers={'Authorization': 'Bearer invalid'}).status_code == 401
        probe = FastAPI()
        probe.dependency_overrides[get_db] = lambda: db
        @probe.get('/')
        def protected(user=Depends(require_teacher)):
            return {'ok': True}
        assert TestClient(probe).get('/', headers=headers).status_code == 403
        role.code = RoleCode.teacher
        assert TestClient(probe).get('/', headers=headers).status_code == 200
        user.password_hash = None
        assert client.get('/api/v1/auth/me', headers=headers).status_code == 401
    finally:
        app.dependency_overrides.clear()


def test_admin_login_and_role_isolation():
    from sqlalchemy import create_engine
    from sqlalchemy.orm import Session
    from sqlalchemy.pool import StaticPool
    from app.core.database import Base
    from app.api.dependencies import require_admin, require_student

    engine = create_engine('sqlite://', connect_args={'check_same_thread': False}, poolclass=StaticPool)
    Base.metadata.create_all(engine)
    with Session(engine) as db:
        db.add_all([Role(id=1, code='admin', name='Администратор'),
                    Role(id=2, code='student', name='Студент'),
                    Role(id=3, code='teacher', name='Преподаватель')])
        for i, email in enumerate(('admin@example.invalid', 'student@example.invalid', 'teacher@example.invalid'), 1):
            db.add(User(id=i, role_id=i, full_name=email, email=email, password_hash=hash_password('correct')))
        db.commit()
        app.dependency_overrides[get_db] = lambda: db
        probe = FastAPI()
        probe.dependency_overrides[get_db] = lambda: db

        @probe.get('/admin')
        def admin_only(user=Depends(require_admin)):
            return {'id': user.id}

        @probe.get('/student')
        def student_only(user=Depends(require_student)):
            return {'id': user.id}

        try:
            client, protected = TestClient(app), TestClient(probe)
            tokens = {}
            for role in ('admin', 'student', 'teacher'):
                response = client.post('/api/v1/auth/login', json={'email': f'{role}@example.invalid', 'password': 'correct'})
                assert response.status_code == 200
                tokens[role] = {'Authorization': 'Bearer ' + response.json()['access_token']}
            assert client.get('/api/v1/auth/me', headers=tokens['admin']).json()['role'] == 'admin'
            assert protected.get('/admin').status_code == 401
            assert protected.get('/admin', headers=tokens['admin']).status_code == 200
            assert protected.get('/admin', headers=tokens['student']).status_code == 403
            assert protected.get('/admin', headers=tokens['teacher']).status_code == 403
            assert protected.get('/student', headers=tokens['admin']).status_code == 403
        finally:
            app.dependency_overrides.clear()
    engine.dispose()
