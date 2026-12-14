from datetime import date

from sqlalchemy import CheckConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base


class SchedulePeriod(Base):
    __tablename__ = 'schedule_period'
    __table_args__ = (
        CheckConstraint('id = 1', name='ck_schedule_period_singleton'),
        CheckConstraint('(start_date IS NULL AND end_date IS NULL) OR '
                        '(start_date IS NOT NULL AND end_date IS NOT NULL AND start_date <= end_date)',
                        name='ck_schedule_period_dates'),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    start_date: Mapped[date | None] = mapped_column()
    end_date: Mapped[date | None] = mapped_column()
