from pydantic import BaseModel


class ConflictReasons(BaseModel):
    exam_conflict: int
    daily_limit_conflict: int
    time_slot_conflict: int


class TeacherRecommendationRead(BaseModel):
    total_debtors: int
    available_debtors: int
    unavailable_debtors: int
    availability_percentage: float
    conflict_reasons: ConflictReasons


class SlotAvailabilityRead(BaseModel):
    time_slot_id: int
    availability_percentage: float
