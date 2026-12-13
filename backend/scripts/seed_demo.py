"""Run from backend: python -m scripts.seed_demo (local synthetic data only)."""
from datetime import date, timedelta
from app.core.security import hash_password
from sqlalchemy import select
from app.core.database import SessionLocal
from app.models import Role, User, StudentGroup, Student, Teacher, Discipline, ControlledDiscipline, Semester, StudentDebt, TimeSlot, ScheduleLesson, DayRetake
from app.models.enums import AssessmentType, LessonType


def main():
    with SessionLocal.begin() as db:
        if db.scalar(select(User.id).where(User.email == 'student@example.invalid')):
            for email in ('student@example.invalid', 'teacher@example.invalid'):
                user = db.scalar(select(User).where(User.email == email))
                if user is not None and user.password_hash is None:
                    user.password_hash = hash_password('DemoRetakes2026!')
            print('Demo already exists; missing demo passwords provisioned')
            return
        roles = {r.code: r.id for r in db.scalars(select(Role))}
        slot = db.scalar(select(TimeSlot).where(TimeSlot.para_number == 2))
        student_user = User(role_id=roles['student'], full_name='Демо Студент', email='student@example.invalid', password_hash=hash_password('DemoRetakes2026!'))
        teacher_user = User(role_id=roles['teacher'], full_name='Демо Преподаватель', email='teacher@example.invalid', password_hash=hash_password('DemoRetakes2026!'))
        group = StudentGroup(name='DEMO-01')
        discipline = Discipline(name='Демо математика', assessment_type=AssessmentType.exam)
        semester = Semester(academic_year='2025/2026', course=1, semester=2)
        db.add_all([student_user, teacher_user, group, discipline, semester])
        db.flush()
        student = Student(user_id=student_user.id, group_id=group.id)
        teacher = Teacher(user_id=teacher_user.id)
        db.add_all([student, teacher])
        db.flush()
        day = date.today() + timedelta(days=7)
        db.add_all([ControlledDiscipline(teacher_id=teacher.id, discipline_id=discipline.id),
                    StudentDebt(student_id=student.id, discipline_id=discipline.id, semester_id=semester.id, current_points=20, deadline=day+timedelta(days=7)),
                    ScheduleLesson(group_id=group.id, discipline_id=discipline.id, teacher_id=teacher.id, time_slot_id=slot.id, date=day-timedelta(days=1), aud_number='DEMO-101', lesson_type=LessonType.practice),
                    DayRetake(discipline_id=discipline.id, responsible_teacher_id=teacher.id, created_by=teacher_user.id, time_slot_id=slot.id, date=day, aud_number='DEMO-101', projected_count=30)])
    print('Demo created')


if __name__ == '__main__':
    main()
