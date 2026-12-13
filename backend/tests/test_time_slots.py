import os
from datetime import time
from unittest.mock import Mock

os.environ.setdefault('DATABASE_URL', 'sqlite://')
from fastapi.testclient import TestClient
from app.main import app
from app.core.database import get_db
from app.models import TimeSlot


def test_time_slots_response():
    db = Mock()
    db.scalars.return_value.all.return_value = [TimeSlot(id=1, para_number=1, start_time=time(9), end_time=time(10, 30))]
    app.dependency_overrides[get_db] = lambda: db
    try:
        response = TestClient(app).get('/api/v1/time-slots')
        assert response.status_code == 200
        assert response.json()[0]['start_time'] == '09:00:00'
    finally:
        app.dependency_overrides.clear()
