from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from app.database import Base, get_db
from app.main import app
from app.models import Discipline, DisciplineDebt, Role, StudentData, StudentGroup, TeacherData, TeacherDiscipline, User, AcademicPeriod


def test_full_session_remains_visible_and_accepts_booking():
    from datetime import datetime, timezone
    from app.models import RetakeSchedule, RetakeSession
    engine = create_engine('sqlite://', connect_args={'check_same_thread': False}, poolclass=StaticPool)
    Base.metadata.create_all(engine)
    with Session(engine) as db:
        sr, tr = Role(code='student', name='Студент'), Role(code='teacher', name='Преподаватель')
        group = StudentGroup(name='A')
        teacher = TeacherData(user=User(full_name='Учитель', email='teacher@test.org', role=tr))
        student = StudentData(user=User(full_name='Студент', email='student@test.org', role=sr), group=group)
        student2 = StudentData(user=User(full_name='Другой', email='other@test.org', role=sr), group=group)
        discipline, period = Discipline(name='Математика'), AcademicPeriod(academic_year='2025/2026', semester=1)
        db.add_all([teacher, student, student2, discipline, period]); db.flush()
        debt = DisciplineDebt(student_id=student.id, discipline_id=discipline.id, academic_period_id=period.id, point_count=10, status='open')
        debt2 = DisciplineDebt(student_id=student2.id, discipline_id=discipline.id, academic_period_id=period.id, point_count=10, status='open')
        schedule = RetakeSchedule(teacher_id=teacher.id, discipline_id=discipline.id, academic_period_id=period.id, created_at=datetime.now(timezone.utc))
        db.add_all([debt, debt2, schedule]); db.flush()
        session = RetakeSession(schedule_id=schedule.id, starts_at=datetime(2035, 1, 1, 10, tzinfo=timezone.utc), ends_at=datetime(2035, 1, 1, 12, tzinfo=timezone.utc), seat_limit=1, status='scheduled')
        db.add(session); db.commit()
        def override_db():
            yield db
        app.dependency_overrides[get_db] = override_db
        try:
            client = TestClient(app)
            response = client.post(f'/retake-sessions/{session.id}/registrations', json={'debt_id': debt2.id})
            assert response.status_code == 201
            data = client.get(f'/students/{student.id}/retake-sessions').json()
            assert data[0]['is_full'] is True
            assert client.get('/retake-sessions').json()[0]['is_full'] is True
            response = client.post(f'/retake-sessions/{session.id}/registrations', json={'debt_id': debt.id})
            assert response.status_code == 201
            assert response.json()['is_full'] is True
        finally:
            app.dependency_overrides.clear()


def test_teacher_sees_all_open_debts_for_assigned_discipline():
    engine = create_engine('sqlite://', connect_args={'check_same_thread': False}, poolclass=StaticPool)
    Base.metadata.create_all(engine)
    with Session(engine) as db:
        role = Role(code='student', name='Студент')
        teacher_role = Role(code='teacher', name='Преподаватель')
        group1, group2 = StudentGroup(name='A'), StudentGroup(name='B')
        teacher = TeacherData(user=User(full_name='Учитель', email='teacher@example.org', role=teacher_role))
        discipline = Discipline(name='Математика')
        students = [StudentData(user=User(full_name=name, email=email, role=role), group=group) for name, email, group in [('Иван', 'a@example.org', group1), ('Анна', 'b@example.org', group2)]]
        period = AcademicPeriod(academic_year='2025/2026', semester=1)
        db.add_all([TeacherDiscipline(teacher=teacher, discipline=discipline), period, *students])
        db.flush()
        db.add_all([DisciplineDebt(student_id=student.id, discipline_id=discipline.id, academic_period_id=period.id, point_count=score, status='open') for student, score in zip(students, [9, 10])])
        db.commit()
        teacher_id, discipline_id = teacher.id, discipline.id
        def override_db():
            yield db
        app.dependency_overrides[get_db] = override_db
        try:
            client = TestClient(app)
            assert client.get('/health').json() == {'status': 'ok'}
            assert client.get(f'/teachers/{teacher_id}/disciplines').json() == [{'id': discipline_id, 'name': 'Математика'}]
            response = client.get(f'/teachers/{teacher_id}/disciplines/{discipline_id}/debts')
            assert response.status_code == 200
            data = response.json()
            assert data['count'] == 2
            assert {(x['full_name'], x['group'], x['points'], x['eligible']) for x in data['students']} == {('Иван', 'A', 9, False), ('Анна', 'B', 10, True)}
            assert client.get(f'/teachers/{teacher_id}/disciplines/999/debts').status_code == 404
        finally:
            app.dependency_overrides.clear()
