from datetime import date as Date, datetime
from sqlalchemy import CheckConstraint, DateTime, Enum, ForeignKey, Index, String, func
from sqlalchemy.orm import Mapped, mapped_column
from app.core.database import Base
from app.models.enums import RetakeStatus


class DayRetake(Base):
    __tablename__ = 'day_retakes'
    __table_args__ = (
        CheckConstraint('projected_count > 0', name='ck_projected_count'),
        Index('ix_retake_discipline', 'discipline_id', 'date', 'time_slot_id'),
        Index('ix_retake_teacher', 'responsible_teacher_id', 'date', 'time_slot_id'),
        Index('ix_retake_date_status', 'date', 'status'),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    discipline_id: Mapped[int] = mapped_column(ForeignKey('disciplines.id', ondelete='RESTRICT'))
    responsible_teacher_id: Mapped[int] = mapped_column(ForeignKey('teachers.id', ondelete='RESTRICT'))
    created_by: Mapped[int] = mapped_column(ForeignKey('users.id', ondelete='RESTRICT'))
    time_slot_id: Mapped[int] = mapped_column(ForeignKey('time_slots.id', ondelete='RESTRICT'))
    date: Mapped[Date] = mapped_column()
    aud_number: Mapped[str] = mapped_column(String(100))
    projected_count: Mapped[int] = mapped_column()
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())
    status: Mapped[RetakeStatus] = mapped_column(Enum(RetakeStatus, name='retake_status'), server_default='scheduled')

