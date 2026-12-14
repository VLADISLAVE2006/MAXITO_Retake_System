from datetime import datetime

from sqlalchemy import Boolean, CheckConstraint, DateTime, ForeignKey, Index, JSON, String, false, func
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base


class Notification(Base):
    __tablename__ = 'notifications'
    __table_args__ = (
        CheckConstraint("event_type IN ('retake_created', 'retake_changed', 'retake_cancelled')", name='ck_notification_event_type'),
        Index('ix_notification_user_created', 'user_id', 'created_at', 'id'),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey('users.id', ondelete='RESTRICT'))
    retake_id: Mapped[int] = mapped_column(ForeignKey('day_retakes.id', ondelete='RESTRICT'))
    event_type: Mapped[str] = mapped_column(String(32))
    before: Mapped[dict | None] = mapped_column(JSON(none_as_null=True), nullable=True)
    after: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    is_read: Mapped[bool] = mapped_column(Boolean, default=False, server_default=false())
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
