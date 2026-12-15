from typing import Literal
from datetime import date, datetime

from pydantic import BaseModel, Field

from app.models.enums import AssessmentType, RetakeStatus
from app.schemas.time_slot import TimeSlotRead
from app.schemas.teacher import RetakeCreate


class AdminDisciplineCard(BaseModel):
    id: int
    name: str
    assessment_type: AssessmentType
    debtors_count: int
    groups: list[str]
    upcoming_retakes: int
    status: Literal['scheduled', 'not_scheduled']


class AdminStatistics(BaseModel):
    total_disciplines: int
    scheduled_disciplines: int
    unscheduled_disciplines: int
    booked_debts: int
    unbooked_debts: int
    blocked_debts: int
    total_students: int
    upcoming_retakes: int


class AdminDashboard(BaseModel):
    statistics: AdminStatistics
    disciplines: list[AdminDisciplineCard]


class AdminDebt(BaseModel):
    debt_id: int
    student_id: int
    full_name: str
    group_name: str
    semester_id: int
    current_points: int
    deadline: date


class AdminRetake(BaseModel):
    id: int
    responsible_teacher_id: int
    teacher_name: str
    date: date
    time_slot: TimeSlotRead
    aud_number: str
    projected_count: int
    registered_count: int
    status: RetakeStatus


class AdminRetakeCreate(RetakeCreate):
    responsible_teacher_id: int = Field(gt=0)


class AdminRetakeResult(AdminRetake):
    model_config = {'from_attributes': True}
    discipline_id: int
    created_by: int


class AdminGroup(BaseModel):
    id: int
    name: str


class AdminCalendarRetake(AdminRetakeResult):
    discipline_name: str
    assessment_type: AssessmentType
    groups: list[AdminGroup]
    elapsed: bool
    can_edit: bool
    can_cancel: bool
    can_replace_teacher: bool
    edit_deadline: datetime


class AdminDisciplineDetail(BaseModel):
    id: int
    name: str
    assessment_type: AssessmentType
    groups: list[str]
    debtors_count: int
    semesters: list[int]
    sdo_url: str | None
    debts: list[AdminDebt]
    retakes: list[AdminRetake]
