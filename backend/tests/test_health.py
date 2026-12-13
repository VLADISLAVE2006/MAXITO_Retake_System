import os
from unittest.mock import Mock

os.environ.setdefault('DATABASE_URL', 'sqlite://')
from fastapi.testclient import TestClient
from sqlalchemy.exc import OperationalError
from app.main import app
from app.core.database import get_db


def test_health():
    assert TestClient(app).get('/health').json() == {'status': 'ok'}


def test_ready_unavailable():
    db = Mock()
    db.execute.side_effect = OperationalError('SELECT 1', {}, Exception())
    app.dependency_overrides[get_db] = lambda: db
    try:
        assert TestClient(app).get('/ready').status_code == 503
    finally:
        app.dependency_overrides.clear()
