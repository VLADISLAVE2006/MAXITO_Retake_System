"""Synthetic local sample; run from backend with python -m scripts.seed_sample."""
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

from sqlalchemy import select

from app.core.database import SessionLocal
from app.core.security import hash_password
from app.models import (ControlledDiscipline, DayRetake, Discipline, Registration, Role,
                        ScheduleLesson, SchedulePeriod, Semester, Student, StudentDebt,
                        StudentGroup, Teacher, TimeSlot, User)


PASSWORD = 'DemoRetakes2026!'
PEOPLE = [
    ('admin@example.invalid', 'Демо Администратор', 'admin'),
    ('teacher.orlov@example.invalid', 'Орлов Илья Сергеевич', 'teacher'),
    ('teacher.belova@example.invalid', 'Белова Мария Павловна', 'teacher'),
    ('anna.sokolova@example.invalid', 'Соколова Анна Игоревна', 'student'),
    ('maxim.orlov@example.invalid', 'Орлов Максим Алексеевич', 'student'),
    ('polina.belova@example.invalid', 'Белова Полина Николаевна', 'student'),
    ('ivan.morozov@example.invalid', 'Морозов Иван Андреевич', 'student'),
]


def seed_archived_retakes(db, today):
    samples = [
        ('anna.sokolova@example.invalid', 'Алгоритмы и структуры данных', 'teacher.orlov@example.invalid', 1, 28, 'ТЕСТ-АРХИВ-01 В-78'),
        ('anna.sokolova@example.invalid', 'Базы данных для индустриальных задач', 'teacher.orlov@example.invalid', 2, 21, 'ТЕСТ-АРХИВ-02 В-78'),
        ('polina.belova@example.invalid', 'Дискретная математика', 'teacher.belova@example.invalid', 3, 14, 'ТЕСТ-АРХИВ-03 В-78'),
    ]
    rooms = [item[5] for item in samples]
    existing = set(db.scalars(select(DayRetake.aud_number).where(DayRetake.aud_number.in_(rooms))))
    if existing == set(rooms):
        return False
    if existing:
        raise ValueError('Some archive sample rooms already exist; no data was changed')
    admin = db.scalar(select(User).where(User.email == 'admin@example.invalid'))
    for student_email, name, teacher_email, number, days, room in samples:
        debt = db.scalar(select(StudentDebt).join(Student, Student.id == StudentDebt.student_id)
                         .join(User, User.id == Student.user_id)
                         .join(Discipline, Discipline.id == StudentDebt.discipline_id)
                         .where(User.email == student_email, Discipline.name == name))
        instructor = db.scalar(select(Teacher).join(User, User.id == Teacher.user_id)
                               .where(User.email == teacher_email))
        slot = db.scalar(select(TimeSlot).where(TimeSlot.para_number == number))
        if not all((admin, debt, instructor, slot)):
            raise ValueError('Sample accounts, debts or time slots are missing')
        retake = DayRetake(discipline_id=debt.discipline_id, responsible_teacher_id=instructor.id,
                           created_by=admin.id, time_slot_id=slot.id, date=today - timedelta(days=days),
                           aud_number=room, projected_count=15, status='scheduled')
        db.add(retake)
        db.flush()
        db.add(Registration(student_debt_id=debt.id, day_retake_id=retake.id, status='archived'))
    db.flush()
    return True


def seed_sample(db, today):
    existing = set(db.scalars(select(User.email).where(User.email.in_([p[0] for p in PEOPLE]))))
    if existing == {p[0] for p in PEOPLE}:
        return seed_archived_retakes(db, today)
    if existing:
        raise ValueError('A sample account already exists; no data was changed')
    if db.scalar(select(StudentGroup.id).where(StudentGroup.name.in_(['TEST-01-24', 'TEST-02-24']))):
        raise ValueError('A sample group already exists; no data was changed')

    roles = {role.code: role.id for role in db.scalars(select(Role))}
    slots = {slot.para_number: slot for slot in db.scalars(select(TimeSlot))}
    if not {'admin', 'student', 'teacher'} <= roles.keys() or not {1, 2, 3} <= slots.keys():
        raise ValueError('Roles and time slots are missing; apply database migrations first')

    password_hash = hash_password(PASSWORD)
    users = {email: User(role_id=roles[role], full_name=name, email=email, password_hash=password_hash)
             for email, name, role in PEOPLE}
    groups = [StudentGroup(name='TEST-01-24'), StudentGroup(name='TEST-02-24')]
    subjects = [
        Discipline(name='Алгоритмы и структуры данных', assessment_type='exam'),
        Discipline(name='Базы данных для индустриальных задач', assessment_type='credit'),
        Discipline(name='Дискретная математика', assessment_type='exam'),
        Discipline(name='Архитектура компьютерных и операционных систем', assessment_type='credit'),
        Discipline(name='Инструменты девопс', assessment_type='coursework'),
    ]
    academic_start = today.year if today.month >= 9 else today.year - 1
    academic_year = f'{academic_start}/{academic_start + 1}'
    semester = db.scalar(select(Semester).where(Semester.academic_year == academic_year,
                         Semester.course == 2, Semester.semester == 1))
    if semester is None:
        semester = Semester(academic_year=academic_year, course=2, semester=1)
        db.add(semester)
    db.add_all([*users.values(), *groups, *subjects])
    db.flush()

    teachers = [Teacher(user_id=users[PEOPLE[i][0]].id) for i in (1, 2)]
    students = [Student(user_id=users[PEOPLE[i][0]].id, group_id=groups[(i - 3) // 2].id)
                for i in range(3, 7)]
    db.add_all([*teachers, *students])
    db.flush()
    db.add_all([ControlledDiscipline(teacher_id=teachers[teacher].id, discipline_id=subjects[subject].id)
                for teacher, subject in ((0, 0), (0, 1), (0, 4), (1, 0), (1, 2), (1, 3))])

    deadline = today + timedelta(days=30)
    debts = [StudentDebt(student_id=students[s].id, discipline_id=subjects[d].id,
                         semester_id=semester.id, current_points=points, deadline=deadline)
             for s, d, points in ((0, 0, 42), (0, 1, 25), (1, 1, 9), (1, 3, 30),
                                  (2, 0, 10), (2, 2, 10), (3, 4, 35), (3, 3, 18))]
    db.add_all(debts)
    db.flush()
    retakes = [DayRetake(discipline_id=subjects[d].id, responsible_teacher_id=teachers[t].id,
                         created_by=users['admin@example.invalid'].id, time_slot_id=slots[slot].id,
                         date=today + timedelta(days=day), aud_number=room, projected_count=capacity,
                         status='scheduled')
               for d, t, slot, day, room, capacity in ((0, 0, 1, 7, 'А-219 В-78', 1),
                   (0, 1, 2, 10, 'Б-301 В-78', 15), (1, 0, 2, 8, 'В-112 В-78', 15),
                   (2, 1, 3, 9, 'А-223 В-78', 15), (3, 1, 1, 11, 'В-317 В-78', 15),
                   (4, 0, 3, 12, 'А-219 В-78', 15))]
    db.add_all(retakes)
    db.flush()
    db.add_all([Registration(student_debt_id=debts[i].id, day_retake_id=retakes[0].id, status='active')
                for i in (0, 4)])
    db.add_all([ScheduleLesson(group_id=groups[group].id, discipline_id=subjects[subject].id,
                teacher_id=teachers[teacher].id, time_slot_id=slots[slot].id,
                date=today + timedelta(days=day), aud_number=room, lesson_type=kind)
                for group, subject, teacher, slot, day, room, kind in (
                    (0, 1, 0, 2, 7, 'В-112 В-78', 'lecture'),
                    (1, 2, 1, 3, 7, 'А-223 В-78', 'practice'),
                    (0, 4, 0, 3, 8, 'А-219 В-78', 'laboratory'))])
    if db.get(SchedulePeriod, 1) is None:
        db.add(SchedulePeriod(id=1, start_date=today - timedelta(days=1), end_date=deadline))
    db.flush()
    seed_archived_retakes(db, today)
    return True


def main():
    today = datetime.now(ZoneInfo('Europe/Moscow')).date()
    with SessionLocal.begin() as db:
        created = seed_sample(db, today)
    print('Sample data created' if created else 'Sample accounts already exist; no changes made')


if __name__ == '__main__':
    main()
