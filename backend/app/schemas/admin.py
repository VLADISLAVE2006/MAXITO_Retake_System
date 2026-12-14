from typing import Literal

from pydantic import BaseModel

from app.models.enums import AssessmentType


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
    total_students: int
    upcoming_retakes: int


class AdminDashboard(BaseModel):
    statistics: AdminStatistics
    disciplines: list[AdminDisciplineCard]
