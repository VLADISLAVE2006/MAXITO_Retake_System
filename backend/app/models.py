from datetime import datetime

from sqlalchemy import CheckConstraint, DateTime, ForeignKey, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


class Role(Base):
    __tablename__ = 'roles'
    id: Mapped[int] = mapped_column(primary_key=True)
    code: Mapped[str] = mapped_column(String(30), unique=True)
    name: Mapped[str] = mapped_column(String(100))


class User(Base):
    __tablename__ = 'users'
    id: Mapped[int] = mapped_column(primary_key=True)
    role_id: Mapped[int] = mapped_column(ForeignKey('roles.id'))
    full_name: Mapped[str] = mapped_column(String(255))
    email: Mapped[str] = mapped_column(String(255), unique=True)
    role: Mapped[Role] = relationship()


class StudentGroup(Base):
    __tablename__ = 'student_groups'
    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(100), unique=True)


class StudentData(Base):
    __tablename__ = 'student_data'
    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey('users.id'), unique=True)
    group_id: Mapped[int] = mapped_column(ForeignKey('student_groups.id'))
    user: Mapped[User] = relationship()
    group: Mapped[StudentGroup] = relationship()


class TeacherData(Base):
    __tablename__ = 'teacher_data'
    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey('users.id'), unique=True)
    user: Mapped[User] = relationship()


class AcademicDepartmentData(Base):
    __tablename__ = 'academic_department_data'
    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey('users.id'), unique=True)


class Discipline(Base):
    __tablename__ = 'disciplines'
    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(255))


class TeacherDiscipline(Base):
    __tablename__ = 'teacher_disciplines'
    __table_args__ = (UniqueConstraint('teacher_id', 'discipline_id'),)
    id: Mapped[int] = mapped_column(primary_key=True)
    teacher_id: Mapped[int] = mapped_column(ForeignKey('teacher_data.id'))
    discipline_id: Mapped[int] = mapped_column(ForeignKey('disciplines.id'))
    teacher: Mapped[TeacherData] = relationship()
    discipline: Mapped[Discipline] = relationship()


class AcademicPeriod(Base):
    __tablename__ = 'academic_periods'
    id: Mapped[int] = mapped_column(primary_key=True)
    academic_year: Mapped[str] = mapped_column(String(9))
    semester: Mapped[int]


class DisciplineDebt(Base):
    __tablename__ = 'discipline_debts'
    __table_args__ = (UniqueConstraint('student_id', 'discipline_id', 'academic_period_id'), CheckConstraint('point_count >= 0'), CheckConstraint("status IN ('open', 'resolved')"))
    id: Mapped[int] = mapped_column(primary_key=True)
    student_id: Mapped[int] = mapped_column(ForeignKey('student_data.id'))
    discipline_id: Mapped[int] = mapped_column(ForeignKey('disciplines.id'))
    academic_period_id: Mapped[int] = mapped_column(ForeignKey('academic_periods.id'))
    point_count: Mapped[int]
    status: Mapped[str] = mapped_column(String(20), default='open')


class Room(Base):
    __tablename__ = 'rooms'
    __table_args__ = (UniqueConstraint('building', 'room_number'),)
    id: Mapped[int] = mapped_column(primary_key=True)
    building: Mapped[str] = mapped_column(String(100))
    room_number: Mapped[str] = mapped_column(String(30))
    capacity: Mapped[int | None]


class RetakeSchedule(Base):
    __tablename__ = 'retake_schedules'
    id: Mapped[int] = mapped_column(primary_key=True)
    teacher_id: Mapped[int] = mapped_column(ForeignKey('teacher_data.id'))
    discipline_id: Mapped[int] = mapped_column(ForeignKey('disciplines.id'))
    academic_period_id: Mapped[int] = mapped_column(ForeignKey('academic_periods.id'))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))


class RetakeSession(Base):
    __tablename__ = 'retake_sessions'
    __table_args__ = (CheckConstraint('ends_at > starts_at'), CheckConstraint('seat_limit > 0'), CheckConstraint("status IN ('scheduled', 'completed', 'cancelled')"))
    id: Mapped[int] = mapped_column(primary_key=True)
    schedule_id: Mapped[int] = mapped_column(ForeignKey('retake_schedules.id'))
    room_id: Mapped[int | None] = mapped_column(ForeignKey('rooms.id'))
    starts_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    ends_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    seat_limit: Mapped[int]
    status: Mapped[str] = mapped_column(String(20), default='scheduled')
    requirements: Mapped[str | None] = mapped_column(Text)


class SemesterSchedule(Base):
    __tablename__ = 'semester_schedule'
    __table_args__ = (CheckConstraint('ends_at > starts_at'), CheckConstraint("event_type IN ('lecture', 'practice')"))
    id: Mapped[int] = mapped_column(primary_key=True)
    academic_period_id: Mapped[int] = mapped_column(ForeignKey('academic_periods.id'))
    discipline_id: Mapped[int] = mapped_column(ForeignKey('disciplines.id'))
    teacher_id: Mapped[int | None] = mapped_column(ForeignKey('teacher_data.id'))
    group_id: Mapped[int | None] = mapped_column(ForeignKey('student_groups.id'))
    event_type: Mapped[str] = mapped_column(String(20))
    starts_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    ends_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    room_id: Mapped[int | None] = mapped_column(ForeignKey('rooms.id'))


class Registration(Base):
    __tablename__ = 'registrations'
    __table_args__ = (CheckConstraint("status IN ('active', 'cancelled')"), CheckConstraint("result IS NULL OR result IN ('passed', 'failed')"))
    id: Mapped[int] = mapped_column(primary_key=True)
    debt_id: Mapped[int] = mapped_column(ForeignKey('discipline_debts.id'))
    retake_session_id: Mapped[int] = mapped_column(ForeignKey('retake_sessions.id'))
    status: Mapped[str] = mapped_column(String(20), default='active')
    registered_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    result: Mapped[str | None] = mapped_column(String(20))
    result_recorded_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
