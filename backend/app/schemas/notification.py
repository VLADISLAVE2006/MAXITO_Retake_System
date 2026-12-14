from datetime import date, datetime, time
from typing import Literal

from pydantic import BaseModel, ConfigDict


class RetakeSnapshot(BaseModel):
    discipline_name: str
    date: date
    time_slot_id: int
    para_number: int
    start_time: time
    end_time: time
    aud_number: str
    responsible_teacher_id: int
    teacher_name: str


class NotificationRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    retake_id: int
    event_type: Literal['retake_created', 'retake_changed', 'retake_cancelled']
    before: RetakeSnapshot | None
    after: RetakeSnapshot | None
    is_read: bool
    created_at: datetime
