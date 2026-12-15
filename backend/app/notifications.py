from sqlalchemy import select

from app.models import Discipline, Notification, Registration, Student, StudentDebt, Teacher, TimeSlot, User
from app.models.enums import RegistrationStatus


def retake_snapshot(db, retake):
    slot = db.get(TimeSlot, retake.time_slot_id)
    teacher = db.get(Teacher, retake.responsible_teacher_id)
    return {'discipline_name': db.get(Discipline, retake.discipline_id).name,
            'date': retake.date.isoformat(), 'time_slot_id': slot.id, 'para_number': slot.para_number,
            'start_time': slot.start_time.isoformat(), 'end_time': slot.end_time.isoformat(),
            'aud_number': retake.aud_number, 'responsible_teacher_id': teacher.id,
            'teacher_name': db.get(User, teacher.user_id).full_name}


def notify_registered_students(db, retake, event_type, before, after):
    user_ids = db.scalars(select(Student.user_id).join(StudentDebt, StudentDebt.student_id == Student.id)
                          .join(Registration, Registration.student_debt_id == StudentDebt.id)
                          .where(Registration.day_retake_id == retake.id,
                                 Registration.status == RegistrationStatus.active).distinct()).all()
    db.add_all([Notification(user_id=user_id, retake_id=retake.id, event_type=event_type,
                             before=before, after=after) for user_id in user_ids])


def notify_debtors(db, retake):
    user_ids = db.scalars(select(Student.user_id).join(StudentDebt, StudentDebt.student_id == Student.id)
                          .where(StudentDebt.discipline_id == retake.discipline_id).distinct()).all()
    snapshot = retake_snapshot(db, retake)
    db.add_all([Notification(user_id=user_id, retake_id=retake.id, event_type='retake_created',
                             before=None, after=snapshot) for user_id in user_ids])


def notify_teachers(db, retake, event_type, before, after, teacher_ids, actor_id):
    user_ids = set(db.scalars(select(Teacher.user_id).where(Teacher.id.in_(teacher_ids))))
    db.add_all([Notification(user_id=user_id, retake_id=retake.id, event_type=event_type,
                             before=before, after=after)
                for user_id in user_ids if user_id != actor_id])
