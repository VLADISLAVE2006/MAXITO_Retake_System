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


def study_day(start, offset):
    weeks, weekday = divmod(start.weekday() + offset, 6)
    return start + timedelta(days=weeks * 7 + weekday - start.weekday())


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


def seed_recommendation_examples(db, today):
    teacher_names = ['Волков Андрей Львович', 'Крылова Елена Олеговна', 'Лебедев Денис Ильич']
    student_names = [
        'Васильева Софья Романовна', 'Кузнецов Артём Олегович', 'Смирнова Дарья Павловна',
        'Ким Михаил Денисович', 'Попова Алиса Ильинична', 'Громов Никита Антонович',
        'Зайцева Ева Борисовна', 'Фомин Роман Игоревич', 'Мельникова Кира Сергеевна',
        'Егоров Тимофей Павлович', 'Фролова Ольга Олеговна', 'Сидоров Алексей Львович',
    ]
    roles = {role.code: role.id for role in db.scalars(select(Role))}
    users = [User(role_id=roles[role], full_name=name, email=f'sample.{role}{i}@example.invalid')
             for role, names in [('teacher', teacher_names), ('student', student_names)]
             for i, name in enumerate(names, 1)]
    emails = {user.email for user in users}
    existing = set(db.scalars(select(User.email).where(User.email.in_(emails))))
    if existing == emails:
        return False
    groups = [StudentGroup(name='TEST-03-24'), StudentGroup(name='TEST-04-24')]
    networks = Discipline(name='Компьютерные сети', assessment_type='credit')
    systems = Discipline(name='Операционные системы', assessment_type='credit')
    stats = Discipline(name='Математическая статистика', assessment_type='exam')
    project = Discipline(name='Проектирование информационных систем', assessment_type='coursework')
    subjects = [networks, systems, stats, project]
    if (existing or db.scalar(select(StudentGroup.id).where(StudentGroup.name.in_([g.name for g in groups])))
            or db.scalar(select(Discipline.id).where(Discipline.name.in_([d.name for d in subjects])))):
        raise ValueError('Part of the recommendation sample already exists; no data was changed')

    def profile(model, email):
        return db.scalars(select(model).join(User).where(User.email == email)).one()

    anna, maxim, polina, ivan = [profile(Student, email) for email, _, role in PEOPLE if role == 'student']
    orlov, belova = [profile(Teacher, email) for email, _, role in PEOPLE if role == 'teacher']
    admin = db.scalar(select(User.id).where(User.email == 'admin@example.invalid'))
    databases, semester = db.execute(select(Discipline, StudentDebt.semester_id).join(StudentDebt)
        .where(StudentDebt.student_id == anna.id, Discipline.name == 'Базы данных для индустриальных задач')).one()
    slots = dict(db.execute(select(TimeSlot.para_number, TimeSlot.id)).all())
    for subject in subjects:
        subject.sdo_url = 'https://online-edu.mirea.ru/'
    db.add_all([*users, *groups, *subjects])
    db.flush()
    teachers = [Teacher(user_id=u.id) for u in users if u.role_id == roles['teacher']]
    group_ids = [anna.group_id, polina.group_id, groups[0].id, groups[1].id]
    students = [Student(user_id=u.id, group_id=group_ids[i % 4])
                for i, u in enumerate(users[len(teachers):])]
    db.add_all([*teachers, *students])
    db.flush()
    volkov, krylova, lebedev = teachers
    for teacher, subject in [(orlov, networks), (belova, stats), (volkov, networks),
                             (krylova, systems), (lebedev, stats), (lebedev, project)]:
        db.add(ControlledDiscipline(teacher_id=teacher.id, discipline_id=subject.id))

    def debt(student, subject, points, days=30):
        row = StudentDebt(student_id=student.id, discipline_id=subject.id, semester_id=semester,
                          current_points=points, deadline=today + timedelta(days=days))
        db.add(row)
        return row

    for subject in (networks, systems, stats):
        debt(anna, subject, 24)
    debt(maxim, project, 22, 6)
    debt(maxim, networks, 10)
    debt(polina, systems, 17)
    debt(ivan, stats, 32, -1)
    debt(ivan, databases, 26)
    debt(ivan, networks, 16)
    debt(ivan, systems, 23)
    combinations = [
        (databases, networks), (databases, systems), (databases, stats), (databases,),
        (networks, systems, databases), (systems, project), (stats, project), (networks, stats),
        (networks, project), (systems, stats), (databases, networks), (project, databases),
    ]
    extra_debts = {}
    for i, (student, disciplines) in enumerate(zip(students, combinations, strict=True)):
        for subject in disciplines:
            extra_debts[i, subject] = debt(student, subject, 12 + i * 3)

    def retake(subject, teacher, day, number, room, capacity, participants=()):
        row = DayRetake(discipline_id=subject.id, responsible_teacher_id=teacher.id, created_by=admin,
                        date=study_day(today, day - 1), time_slot_id=slots[number], aud_number=room,
                        projected_count=capacity, status='scheduled')
        db.add(row)
        db.flush()
        for i in participants:
            db.add(Registration(student_debt_id=extra_debts[i, subject].id, day_retake_id=row.id, status='active'))

    retake(networks, volkov, 7, 4, 'Г-401 В-78', 12, (0, 7))
    retake(networks, volkov, 8, 3, 'Г-402 В-78', 2, (4, 8, 10))
    retake(systems, krylova, 8, 4, 'Г-403 В-78', 4, (1, 5))
    retake(systems, krylova, 9, 2, 'Г-403 В-78', 10, (9,))
    retake(stats, lebedev, 8, 5, 'Г-404 В-78', 3, (2, 6, 9))
    retake(stats, belova, 12, 2, 'Г-405 В-78', 10, (7,))
    retake(project, lebedev, 13, 4, 'Г-404 В-78', 6, (5, 6, 8))

    for day, number, subject, teacher, kind in [
        (7, 5, systems, krylova, 'practice'), (8, 1, stats, lebedev, 'lecture'),
        (8, 4, networks, volkov, 'practice'), (9, 1, networks, volkov, 'lecture'),
        (9, 3, systems, krylova, 'laboratory'), (12, 4, project, lebedev, 'practice'),
    ]:
        for offset, group_id in enumerate(group_ids):
            db.add(ScheduleLesson(group_id=group_id, discipline_id=subject.id, teacher_id=teacher.id,
                                  time_slot_id=slots[(number + offset - 1) % 7 + 1],
                                  date=study_day(today, day - 1), aud_number=f'Д-{201 + offset} В-78',
                                  lesson_type=kind))
    db.flush()
    return True


def seed_publication_example(db, today):
    name = 'Тестирование программного обеспечения'
    if db.scalar(select(Discipline.id).where(Discipline.name == name)):
        return False
    subject = Discipline(name=name, assessment_type='credit', sdo_url='https://online-edu.mirea.ru/')
    teacher_id = db.scalars(select(Teacher.id).join(User).where(User.email == 'teacher.orlov@example.invalid')).one()
    emails = ['polina.belova@example.invalid', *(f'sample.student{i}@example.invalid' for i in (1, 3, 4, 5, 7))]
    students = db.scalars(select(Student.id).join(User).where(User.email.in_(emails))).all()
    if len(students) != len(emails):
        raise ValueError('Publication sample students are missing')
    semester = db.scalars(select(StudentDebt.semester_id).join(Discipline)
                          .where(Discipline.name == 'Компьютерные сети')).first()
    db.add(subject)
    db.flush()
    db.add(ControlledDiscipline(teacher_id=teacher_id, discipline_id=subject.id))
    deadline = today + timedelta(days=30)
    db.add_all([StudentDebt(student_id=s, discipline_id=subject.id, semester_id=semester,
                            current_points=25, deadline=deadline) for s in students])
    period = db.get(SchedulePeriod, 1)
    if period is None:
        db.add(SchedulePeriod(id=1, start_date=today - timedelta(days=1), end_date=deadline))
    elif period.start_date is None and period.end_date is None:
        period.start_date = today - timedelta(days=1)
        period.end_date = deadline
    db.flush()
    return True


def seed_group_lessons(db):
    groups = db.scalars(select(StudentGroup).where(StudentGroup.name.in_(
        [f'TEST-{n:02}-24' for n in range(1, 5)])).order_by(StudentGroup.name)).all()
    slots = dict(db.execute(select(TimeSlot.para_number, TimeSlot.id)).all())
    lessons = db.scalars(select(ScheduleLesson).where(
        ScheduleLesson.group_id.in_([group.id for group in groups])).order_by(ScheduleLesson.id)).all()
    rooms = {'lecture': 'В-112 В-78', 'practice': 'А-223 В-78', 'laboratory': 'А-219 В-78'}
    templates = {}
    for lesson in lessons:
        if lesson.aud_number == rooms.get(lesson.lesson_type):
            templates.setdefault(lesson.lesson_type, lesson)
    if templates.keys() != rooms.keys():
        return False

    start = templates['lecture'].date - timedelta(days=7)
    occupied = {(row.date, row.time_slot_id, row.group_id) for row in lessons}
    busy = {(row.date, row.time_slot_id, row.teacher_id) for row in lessons}
    busy.update(db.execute(select(DayRetake.date, DayRetake.time_slot_id, DayRetake.responsible_teacher_id)
                           .where(DayRetake.status == 'scheduled')))
    created = False
    for day, first, kinds in [
        (1, 1, ('lecture', 'practice', 'laboratory')),
        (2, 2, ('practice', 'lecture')),
        (3, 1, ('laboratory', 'practice')),
        (4, 2, ('lecture', 'laboratory')),
        (5, 1, ('practice', 'lecture', 'laboratory')),
        (6, 2, ('laboratory', 'practice')),
        (7, 6, ('practice',)),
        (9, 4, ('lecture',)),
        (10, 3, ('laboratory', 'practice')),
        (11, 2, ('lecture', 'practice')),
        (12, 1, ('practice',)),
        (13, 1, ('lecture', 'laboratory', 'practice')),
    ]:
        date = study_day(start, day - 1)
        for offset, group in enumerate(groups):
            for number, kind in enumerate(kinds, first + offset):
                slot = slots[(number - 1) % 7 + 1]
                source = templates[kind]
                if (date, slot, group.id) in occupied or (date, slot, source.teacher_id) in busy:
                    continue
                db.add(ScheduleLesson(group_id=group.id, discipline_id=source.discipline_id,
                                      teacher_id=source.teacher_id, time_slot_id=slot, date=date,
                                      aud_number=source.aud_number, lesson_type=kind))
                occupied.add((date, slot, group.id))
                busy.add((date, slot, source.teacher_id))
                created = True
    db.flush()
    return created


def seed_sample(db, today):
    if today.weekday() == 6:
        today += timedelta(days=1)
    existing = set(db.scalars(select(User.email).where(User.email.in_([p[0] for p in PEOPLE]))))
    if existing == {p[0] for p in PEOPLE}:
        archived = seed_archived_retakes(db, today)
        recommendations = seed_recommendation_examples(db, today)
        publication = seed_publication_example(db, today)
        return seed_group_lessons(db) or publication or recommendations or archived
    if existing:
        raise ValueError('A sample account already exists; no data was changed')
    if db.scalar(select(StudentGroup.id).where(StudentGroup.name.in_(['TEST-01-24', 'TEST-02-24']))):
        raise ValueError('A sample group already exists; no data was changed')

    roles = {role.code: role.id for role in db.scalars(select(Role))}
    slots = {slot.para_number: slot for slot in db.scalars(select(TimeSlot))}
    if not {'admin', 'student', 'teacher'} <= roles.keys() or not set(range(1, 8)) <= slots.keys():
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
    for subject in subjects:
        subject.sdo_url = 'https://online-edu.mirea.ru/'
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
                         date=study_day(today, day - 1), aud_number=room, projected_count=capacity,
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
                date=study_day(today, day - 1), aud_number=room, lesson_type=kind)
                for group, subject, teacher, slot, day, room, kind in (
                    (0, 1, 0, 2, 7, 'В-112 В-78', 'lecture'),
                    (1, 2, 1, 3, 7, 'А-223 В-78', 'practice'),
                    (0, 4, 0, 3, 8, 'А-219 В-78', 'laboratory'))])
    db.flush()
    seed_archived_retakes(db, today)
    seed_recommendation_examples(db, today)
    seed_publication_example(db, today)
    seed_group_lessons(db)
    return True


def main():
    today = datetime.now(ZoneInfo('Europe/Moscow')).date()
    with SessionLocal.begin() as db:
        created = seed_sample(db, today)
    print('Sample data created' if created else 'Sample accounts already exist; no changes made')


if __name__ == '__main__':
    main()
