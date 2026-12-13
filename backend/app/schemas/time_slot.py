from datetime import time
from pydantic import BaseModel, ConfigDict


class TimeSlotRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    para_number: int
    start_time: time
    end_time: time
