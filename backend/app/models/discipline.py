from sqlalchemy import Enum, ForeignKey, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column
from app.core.database import Base
from app.models.enums import AssessmentType


class Discipline(Base):
    __tablename__ = 'disciplines'

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(255))
    assessment_type: Mapped[AssessmentType] = mapped_column(Enum(AssessmentType, name='assessment_type'))
    sdo_url: Mapped[str | None] = mapped_column(String(2048), nullable=True)


class ControlledDiscipline(Base):
    __tablename__ = 'controlled_disciplines'
    __table_args__ = (
        UniqueConstraint('teacher_id', 'discipline_id', name='uq_controlled_discipline'),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    teacher_id: Mapped[int] = mapped_column(ForeignKey('teachers.id', ondelete='RESTRICT'))
    discipline_id: Mapped[int] = mapped_column(ForeignKey('disciplines.id', ondelete='RESTRICT'), index=True)

