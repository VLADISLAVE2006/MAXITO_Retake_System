from datetime import date as Date, time
from sqlalchemy import CheckConstraint, Enum, ForeignKey, Index, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column
from app.core.database import Base
from app.models.enums import LessonType


class TimeSlot(Base):
    __tablename__ = 'time_slots'
    __table_args__ = (
        CheckConstraint('para_number BETWEEN 1 AND 7', name='ck_para_number'),
        CheckConstraint('end_time > start_time', name='ck_slot_time'),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    para_number: Mapped[int] = mapped_column(unique=True)
    start_time: Mapped[time] = mapped_column()
    end_time: Mapped[time] = mapped_column()


class ScheduleLesson(Base):
    __tablename__ = 'schedule_lessons'
    __table_args__ = (
        UniqueConstraint('group_id', 'date', 'time_slot_id', name='uq_group_lesson'),
        Index('ix_teacher_lesson', 'teacher_id', 'date', 'time_slot_id'),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    group_id: Mapped[int] = mapped_column(ForeignKey('student_groups.id', ondelete='RESTRICT'))
    discipline_id: Mapped[int] = mapped_column(ForeignKey('disciplines.id', ondelete='RESTRICT'))
    teacher_id: Mapped[int] = mapped_column(ForeignKey('teachers.id', ondelete='RESTRICT'))
    time_slot_id: Mapped[int] = mapped_column(ForeignKey('time_slots.id', ondelete='RESTRICT'))
    date: Mapped[Date] = mapped_column()
    aud_number: Mapped[str] = mapped_column(String(100))
    lesson_type: Mapped[LessonType] = mapped_column(Enum(LessonType, name='lesson_type'))

