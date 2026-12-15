from datetime import date as Date
from typing import Literal
from pydantic import BaseModel
from app.models.enums import AssessmentType, LessonType, RegistrationStatus, RetakeStatus
from app.schemas.admin import AdminGroup
from app.schemas.time_slot import TimeSlotRead


class CalendarEvent(BaseModel):
    id: int
    event_type: Literal['lesson', 'retake']
    lesson_type: LessonType | None = None
    assessment_type: AssessmentType | None = None
    discipline_id: int
    discipline_name: str
    date: Date
    time_slot: TimeSlotRead
    teacher_id: int
    teacher_name: str
    aud_number: str
    groups: list[AdminGroup]
    status: RetakeStatus
    blocks_retake: bool
    registered_count: int | None = None
    projected_count: int | None = None
    student_debt_id: int | None = None
    registration_id: int | None = None
    registration_status: RegistrationStatus | None = None
    lesson_conflict: LessonType | None = None


class CalendarRead(BaseModel):
    date_from: Date
    date_to: Date
    events: list[CalendarEvent]
