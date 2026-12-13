from datetime import datetime
from sqlalchemy import DateTime, Enum, ForeignKey, Index, func, text
from sqlalchemy.orm import Mapped, mapped_column
from app.core.database import Base
from app.models.enums import RegistrationStatus


class Registration(Base):
    __tablename__ = 'registrations'
    __table_args__ = (
        Index('uq_active_registration', 'student_debt_id', unique=True, postgresql_where=text("status = 'active'"), sqlite_where=text("status = 'active'")),
        Index('ix_registration_debt_status', 'student_debt_id', 'status'),
        Index('ix_registration_retake_status', 'day_retake_id', 'status'),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    student_debt_id: Mapped[int] = mapped_column(ForeignKey('student_debts.id', ondelete='RESTRICT'))
    day_retake_id: Mapped[int] = mapped_column(ForeignKey('day_retakes.id', ondelete='RESTRICT'))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())
    status: Mapped[RegistrationStatus] = mapped_column(Enum(RegistrationStatus, name='registration_status'), server_default='active')

