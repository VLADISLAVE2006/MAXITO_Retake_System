from datetime import date as Date, datetime
from pydantic import BaseModel, Field, ConfigDict
from app.models.enums import AssessmentType, RegistrationStatus, RetakeStatus
from app.schemas.time_slot import TimeSlotRead

class TeacherProfile(BaseModel):
    id: int
    user_id: int
    full_name: str
    email: str

class DisciplineRead(BaseModel):
    id: int
    name: str
    assessment_type: AssessmentType
    debtors_count: int

class DebtorRead(BaseModel):
    debt_id: int
    student_id: int
    full_name: str
    group_name: str
    semester_id: int
    academic_year: str
    course: int
    semester: int
    current_points: int
    deadline: Date
    eligible: bool
    expired: bool
    registered: bool

class DisciplineStatistics(BaseModel):
    total_debts: int
    total_debtors: int
    eligible_debts: int
    ineligible_debts: int
    unregistered_debts: int
    expired_debts: int
    registered_debts: int
    upcoming_retakes: int

class RetakeCreate(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, extra='forbid')
    discipline_id: int = Field(gt=0)
    date: Date
    time_slot_id: int = Field(gt=0)
    aud_number: str = Field(min_length=1, max_length=100)
    projected_count: int = Field(gt=0, le=2147483647)

class RetakeUpdate(BaseModel):
    responsible_teacher_id: int | None = Field(default=None, gt=0)
    model_config = ConfigDict(str_strip_whitespace=True, extra='forbid')
    date: Date | None = None
    time_slot_id: int | None = Field(default=None, gt=0)
    aud_number: str | None = Field(default=None, min_length=1, max_length=100)
    projected_count: int | None = Field(default=None, gt=0, le=2147483647)

class TeacherRetakeRead(BaseModel):
    id: int
    discipline_id: int
    discipline_name: str
    responsible_teacher_id: int
    teacher_name: str
    created_by: int
    date: Date
    time_slot: TimeSlotRead
    aud_number: str
    projected_count: int
    registered_count: int
    load_warning: bool
    status: RetakeStatus
    elapsed: bool
    can_edit: bool
    can_cancel: bool
    can_replace_teacher: bool
    edit_deadline: datetime

class ReplacementTeacher(BaseModel):
    id: int
    full_name: str

class ParticipantRead(BaseModel):
    registration_id: int
    debt_id: int
    student_id: int
    full_name: str
    group_name: str
    status: RegistrationStatus


class RecommendationConflicts(BaseModel):
    exam_conflict: int
    daily_limit_conflict: int
    time_slot_conflict: int


class TeacherRecommendation(BaseModel):
    total_debtors: int
    available_debtors: int
    unavailable_debtors: int
    availability_percentage: float
    conflict_reasons: RecommendationConflicts
