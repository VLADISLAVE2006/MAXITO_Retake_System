from datetime import date
from sqlalchemy import CheckConstraint, ForeignKey, Index, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column
from app.core.database import Base


class StudentDebt(Base):
    __tablename__ = 'student_debts'
    __table_args__ = (
        UniqueConstraint('student_id', 'discipline_id', 'semester_id', name='uq_student_debt'),
        CheckConstraint('current_points >= 0', name='ck_current_points'),
        Index('ix_debt_discipline_deadline', 'discipline_id', 'deadline'),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    student_id: Mapped[int] = mapped_column(ForeignKey('students.id', ondelete='RESTRICT'))
    discipline_id: Mapped[int] = mapped_column(ForeignKey('disciplines.id', ondelete='RESTRICT'))
    semester_id: Mapped[int] = mapped_column(ForeignKey('semesters.id', ondelete='RESTRICT'))
    current_points: Mapped[int] = mapped_column()
    deadline: Mapped[date] = mapped_column(index=True)

