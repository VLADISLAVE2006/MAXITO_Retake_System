from datetime import date, datetime, time, timedelta

import pytest
from sqlalchemy import create_engine, func, select
from sqlalchemy.orm import Session

from app.core.database import Base
from app.core.security import verify_password
from app.models import (DayRetake, Discipline, Registration, Role, ScheduleLesson,
                        SchedulePeriod, Student, StudentDebt, Teacher, TimeSlot, User)


@pytest.mark.parametrize('offset', range(7))
def test_sample_seed_is_repeatable_and_keeps_existing_data(offset):
    from scripts.seed_sample import PASSWORD, seed_sample

    engine = create_engine('sqlite://')
    Base.metadata.create_all(engine)
    with Session(engine) as db:
        db.add_all([Role(code=code, name=code) for code in ('student', 'teacher', 'admin')])
        db.add_all([TimeSlot(para_number=i, start_time=time(i + 8), end_time=time(i + 8, 30))
                    for i in range(1, 8)])
        db.add(SchedulePeriod(id=1, start_date=date(2026, 1, 1), end_date=date(2027, 1, 1)))
        db.commit()
        today = date(2026, 12, 16) + timedelta(days=offset)
        assert seed_sample(db, today) is True
        for model in (ScheduleLesson, DayRetake):
            assert all(day.weekday() != 6 for day in db.scalars(select(model.date)))
        db.commit()
        assert set(db.scalars(select(Discipline.sdo_url))) == {'https://online-edu.mirea.ru/'}
        before = {model: db.scalar(select(func.count()).select_from(model)) for model in
                  (User, Discipline, StudentDebt, ScheduleLesson, DayRetake, Registration)}
        assert seed_sample(db, today + timedelta(days=1)) is False
        db.commit()
        assert before == {model: db.scalar(select(func.count()).select_from(model)) for model in before}
        assert {9, 10, 42} <= set(db.scalars(select(StudentDebt.current_points)))
        assert before[User] >= 6 and before[Registration] >= 1 and before[ScheduleLesson] == 111
        assert verify_password(PASSWORD, db.scalar(select(User).where(User.email == 'anna.sokolova@example.invalid')).password_hash)
        assert db.get(SchedulePeriod, 1).start_date == date(2026, 1, 1)
        assert any(day > date(2026, 12, 16) for day in db.scalars(select(DayRetake.date)))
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


def test_archived_samples_are_past_and_do_not_replace_active_registrations():
    from scripts.seed_sample import seed_sample

    today = date(2026, 12, 16)
    engine = create_engine('sqlite://')
    Base.metadata.create_all(engine)
    with Session(engine) as db:
        db.add_all([Role(code=code, name=code) for code in ('student', 'teacher', 'admin')])
        db.add_all([TimeSlot(para_number=i, start_time=time(i + 8), end_time=time(i + 8, 30))
                    for i in range(1, 8)])
        db.commit()
        seed_sample(db, today)
        db.commit()
        archived = db.scalars(select(Registration).where(Registration.status == 'archived')).all()
        assert len(archived) >= 3
        assert all(db.get(DayRetake, item.day_retake_id).date < today for item in archived)
        assert db.scalar(select(func.count()).select_from(Registration).join(StudentDebt)
                         .join(Discipline).where(Registration.status == 'active',
                         Discipline.name == 'Алгоритмы и структуры данных')) == 2
        before = db.scalar(select(func.count()).select_from(DayRetake))
        seed_sample(db, today)
        db.commit()
        assert db.scalar(select(func.count()).select_from(DayRetake)) == before
    engine.dispose()


def test_sample_recommendations(monkeypatch):
    from app.api.v1 import student
    from app.api.v1.recommendations import recommendations
    from app.api.v1.teacher_recommendations import calculate_recommendations
    from scripts.seed_sample import seed_sample

    today = date(2026, 12, 16)
    monkeypatch.setattr(student, 'moscow_now', lambda: datetime.combine(today, time(10)))
    engine = create_engine('sqlite://')
    Base.metadata.create_all(engine)
    with Session(engine) as db:
        db.add_all([Role(code=code, name=code) for code in ('student', 'teacher', 'admin')])
        db.add_all([TimeSlot(para_number=i, start_time=time(i + 8), end_time=time(i + 8, 30))
                    for i in range(1, 8)])
        seed_sample(db, today)
        db.commit()
        assert db.scalar(select(func.count()).select_from(Student)) == 16
        assert db.scalar(select(func.count()).select_from(Teacher)) == 5
        anna = db.scalar(select(Student).join(User).where(User.email == 'anna.sokolova@example.invalid'))
        ids = db.scalars(select(StudentDebt.id).where(StudentDebt.student_id == anna.id)).all()
        lessons = db.scalars(select(ScheduleLesson).where(ScheduleLesson.group_id == anna.group_id)).all()
        assert len({lesson.date for lesson in lessons}) >= 10
        assert len({(lesson.date, lesson.time_slot_id) for lesson in lessons}) == len(lessons)
        assert any(lesson.date == today for lesson in lessons)
        fixed = recommendations(ids, False, anna, db)['items']
        flexible = recommendations(ids, True, anna, db)['items']
        assert len(fixed) == len(flexible) == len(ids) == 5
        assert [item['action'] for item in fixed].count('keep') == 1
        assert [item['action'] for item in fixed].count('create') == 4
        assert 'transfer' in {item['action'] for item in flexible}
        assert any(item['has_gap'] for item in flexible)
        maxim = db.scalar(select(Student).join(User).where(User.email == 'maxim.orlov@example.invalid'))
        eligible = db.scalars(select(StudentDebt.id).where(StudentDebt.student_id == maxim.id,
                                                           StudentDebt.current_points >= 10)).all()
        plan = recommendations(eligible, False, maxim, db)
        assert len(plan['items']) == 2
        assert len(plan['unassigned_debt_ids']) == 1
        subject = db.scalar(select(Discipline.id).where(Discipline.name == 'Базы данных для индустриальных задач'))
        day = today + timedelta(days=8)
        busy = calculate_recommendations(db, subject, day, 3)
        assert all(busy['conflict_reasons'].values())
        assert 0 < busy['available_debtors'] < calculate_recommendations(db, subject, day, 7)['available_debtors']
    engine.dispose()
