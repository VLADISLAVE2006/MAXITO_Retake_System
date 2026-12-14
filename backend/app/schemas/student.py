from datetime import date as Date
from pydantic import BaseModel
from app.models.enums import AssessmentType, RetakeStatus, LessonType
from app.schemas.time_slot import TimeSlotRead


class StudentProfile(BaseModel):
    id: int
    user_id: int
    full_name: str
    email: str
    group_id: int
    group_name: str


class DebtRead(BaseModel):
    id: int
    discipline_id: int
    discipline_name: str
    assessment_type: AssessmentType
    sdo_url: str | None
    semester_id: int
    academic_year: str
    course: int
    semester: int
    current_points: int
    deadline: Date
    eligible: bool
    expired: bool
    active_registration_id: int | None


class StudentStatistics(BaseModel):
    total_debts: int
    eligible_debts: int
    ineligible_debts: int
    registered_debts: int
    unregistered_debts: int
    upcoming_retakes: int
    expired_debts: int
    nearest_deadline: Date | None


class RetakeRead(BaseModel):
    id: int
    discipline_id: int
    discipline_name: str
    responsible_teacher_id: int
    teacher_name: str
    date: Date
    time_slot: TimeSlotRead
    aud_number: str
    projected_count: int
    registered_count: int
    load_warning: bool
    lesson_conflict: LessonType | None
    status: RetakeStatus
    elapsed: bool
