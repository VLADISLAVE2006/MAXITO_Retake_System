from typing import Literal
from pydantic import BaseModel
from app.schemas.student import RetakeRead

class RecommendationItem(BaseModel):
    student_debt_id: int
    action: Literal['keep','transfer','create']
    retake: RetakeRead

class RecommendationRead(BaseModel):
    items: list[RecommendationItem]
    unassigned_debt_ids: list[int]
    total_weight: int
    timed_out: bool
