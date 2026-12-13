from sqlalchemy import CheckConstraint, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column
from app.core.database import Base


class Semester(Base):
    __tablename__ = 'semesters'
    __table_args__ = (
        UniqueConstraint('academic_year', 'course', 'semester', name='uq_semester'),
        CheckConstraint('course > 0', name='ck_course'),
        CheckConstraint('semester IN (1, 2)', name='ck_semester'),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    academic_year: Mapped[str] = mapped_column(String(9))
    course: Mapped[int] = mapped_column()
    semester: Mapped[int] = mapped_column()

