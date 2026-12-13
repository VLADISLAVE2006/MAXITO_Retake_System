from datetime import datetime
from pydantic import BaseModel, Field
from app.models.enums import RegistrationStatus
from app.schemas.student import RetakeRead


class RegistrationCreate(BaseModel):
    student_debt_id: int = Field(gt=0)
    day_retake_id: int = Field(gt=0)


class RegistrationUpdate(BaseModel):
    day_retake_id: int = Field(gt=0)


class RegistrationRead(BaseModel):
    id: int
    student_debt_id: int
    day_retake_id: int
    status: RegistrationStatus
    created_at: datetime
    updated_at: datetime
    retake: RetakeRead
