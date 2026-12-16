import os
from datetime import date, datetime
from uuid import uuid4

import pytest
from alembic import command
from alembic.config import Config
from fastapi import HTTPException
from sqlalchemy import create_engine, event, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session
from sqlalchemy.schema import CreateSchema, DropSchema

from app.api.v1 import admin, calendars, recommendations, registrations, student
from app.api.v1.teacher import validate_student_daily_limits
from app.core import database
from app.models import DayRetake, Registration, Student, StudentDebt, User
from scripts.seed_sample import seed_sample


@pytest.fixture
def postgres(monkeypatch):
    url = os.getenv('TEST_POSTGRES_URL')
    if not url:
        pytest.skip('Set TEST_POSTGRES_URL to run PostgreSQL integration tests')
    schema = 'test_' + uuid4().hex
    engine = create_engine(url, connect_args={'options': f'-csearch_path={schema} -cstatement_timeout=5000'})
    with engine.begin() as conn:
        conn.execute(CreateSchema(schema))
    try:
        monkeypatch.setattr(database, 'engine', engine)
        cfg = Config('alembic.ini')
        command.upgrade(cfg, 'head')
        command.current(cfg, check_heads=True)
        with Session(engine) as db:
            seed_sample(db, date(2026, 12, 16))
            db.commit()
        yield engine
    finally:
        with engine.begin() as conn:
            conn.execute(DropSchema(schema, cascade=True))
        engine.dispose()


def test_migrations_active_registration_index_and_student_lock(postgres):
    with Session(postgres) as db, Session(postgres) as writer:
        reg = db.scalars(select(Registration).where(Registration.status == 'active')).first()
        retake = db.get(DayRetake, reg.day_retake_id)
        student_id = db.get(StudentDebt, reg.student_debt_id).student_id
        writer.execute(select(Student.id).where(Student.id == student_id).with_for_update())
        with pytest.raises(HTTPException) as conflict:
            validate_student_daily_limits(db, retake, retake.date, retake.time_slot_id)
        assert conflict.value.status_code == 409
        assert conflict.value.__cause__.orig.sqlstate == '55P03'
        assert not db.in_transaction()
        writer.rollback()
        db.add(Registration(student_debt_id=reg.student_debt_id, day_retake_id=retake.id, status='archived'))
        db.flush()
        with pytest.raises(IntegrityError) as duplicate:
            db.add(Registration(student_debt_id=reg.student_debt_id, day_retake_id=retake.id, status='active'))
            db.flush()
        assert duplicate.value.orig.diag.constraint_name == 'uq_active_registration'


def test_schedule_query_counts_and_pool_release(postgres, monkeypatch):
    def now():
        return datetime(2026, 12, 16, 10)

    monkeypatch.setattr(student, 'moscow_now', now)
    monkeypatch.setattr(admin, 'now_moscow', now)
    optimize = recommendations.optimize

    def check_pool(*args):
        assert postgres.pool.checkedout() == 0
        return optimize(*args)

    monkeypatch.setattr(recommendations, 'optimize', check_pool)
    with Session(postgres) as db:
        pupil = db.scalar(select(Student).join(User).where(User.email == 'anna.sokolova@example.invalid'))
        debts = db.scalars(select(StudentDebt.id).where(StudentDebt.student_id == pupil.id)).all()
        queries = []
        event.listen(db.connection(), 'before_cursor_execute', lambda *args: queries.append(args[2]))
        assert registrations.registrations(pupil, db)
        assert len(queries) == 1
        queries.clear()
        calendar = calendars.read_calendar(db, date(2026, 12, 1), date(2027, 1, 31), pupil=pupil)
        assert any(item.registration_id for item in calendar.events)
        assert len(queries) == 3
        queries.clear()
        assert admin.export_retakes(db).body
        assert len(queries) == 2
        assert recommendations.recommendations(debts, False, pupil, db)['items']
        assert postgres.pool.checkedout() == 0
