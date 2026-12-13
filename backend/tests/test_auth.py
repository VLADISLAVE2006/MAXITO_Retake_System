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
