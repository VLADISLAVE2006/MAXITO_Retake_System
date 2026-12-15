from typing import Literal
from pydantic import BaseModel, ConfigDict, Field, model_validator
from app.schemas.student import RetakeRead
from app.schemas.registration import RegistrationRead

class RecommendationItem(BaseModel):
    student_debt_id: int
    action: Literal['keep','transfer','create']
    retake: RetakeRead
    has_gap: bool
    conflicting_discipline_name: str | None

class RecommendationRead(BaseModel):
    items: list[RecommendationItem]
    unassigned_debt_ids: list[int]
    total_weight: int
    timed_out: bool


class ApplyRecommendationItem(BaseModel):
    model_config = ConfigDict(extra='forbid')
    student_debt_id: int = Field(gt=0)
    day_retake_id: int = Field(gt=0)
    expected_registration_id: int | None = Field(gt=0)


class ApplyRecommendations(BaseModel):
    model_config = ConfigDict(extra='forbid')
    items: list[ApplyRecommendationItem] = Field(min_length=1, max_length=50)

    @model_validator(mode='after')
    def unique_debts(self):
        if len({item.student_debt_id for item in self.items}) != len(self.items):
            raise ValueError('Each debt must appear only once')
        return self


class AppliedRecommendations(BaseModel):
    registrations: list[RegistrationRead]
