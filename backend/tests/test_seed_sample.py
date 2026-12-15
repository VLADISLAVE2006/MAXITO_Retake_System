from datetime import date, time

import pytest
from sqlalchemy import create_engine, func, select
from sqlalchemy.orm import Session

from app.core.database import Base
from app.core.security import verify_password
from app.models import (DayRetake, Discipline, Registration, Role, ScheduleLesson,
                        SchedulePeriod, StudentDebt, TimeSlot, User)


def test_sample_seed_is_repeatable_and_keeps_existing_data():
    from scripts.seed_sample import PASSWORD, seed_sample

    engine = create_engine('sqlite://')
    Base.metadata.create_all(engine)
    with Session(engine) as db:
        db.add_all([Role(code=code, name=code) for code in ('student', 'teacher', 'admin')])
        db.add_all([TimeSlot(para_number=i, start_time=time(i + 8), end_time=time(i + 8, 30))
                    for i in range(1, 8)])
        db.add(SchedulePeriod(id=1, start_date=date(2026, 1, 1), end_date=date(2027, 1, 1)))
        db.commit()
        assert seed_sample(db, date(2026, 12, 16)) is True
        db.commit()
        before = {model: db.scalar(select(func.count()).select_from(model)) for model in
                  (User, Discipline, StudentDebt, ScheduleLesson, DayRetake, Registration)}
        assert seed_sample(db, date(2026, 12, 16)) is False
        db.commit()
        assert before == {model: db.scalar(select(func.count()).select_from(model)) for model in before}
        assert {9, 10, 42} <= set(db.scalars(select(StudentDebt.current_points)))
        assert before[User] >= 6 and before[Registration] >= 1 and before[ScheduleLesson] >= 3
        assert verify_password(PASSWORD, db.scalar(select(User).where(User.email == 'anna.sokolova@example.invalid')).password_hash)
        assert db.get(SchedulePeriod, 1).start_date == date(2026, 1, 1)
        assert min(db.scalars(select(DayRetake.date))) > date(2026, 12, 16)
    engine.dispose()


def test_sample_seed_does_not_overwrite_existing_accounts():
    from scripts.seed_sample import seed_sample

    engine = create_engine('sqlite://')
    Base.metadata.create_all(engine)
    with Session(engine) as db:
        role = Role(code='teacher', name='teacher')
        db.add(role)
        db.flush()
        db.add(User(role_id=role.id, full_name='Existing', email='teacher.orlov@example.invalid'))
        db.commit()
        with pytest.raises(ValueError, match='already exists'):
            seed_sample(db, date(2026, 12, 16))
        assert db.scalar(select(User.full_name)) == 'Existing'
    engine.dispose()
