from datetime import date

from pydantic import BaseModel, ConfigDict, model_validator


class SchedulePeriodRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    start_date: date | None
    end_date: date | None


class SchedulePeriodUpdate(BaseModel):
    model_config = ConfigDict(extra='forbid')
    start_date: date
    end_date: date

    @model_validator(mode='after')
    def validate_dates(self):
        if self.start_date > self.end_date:
            raise ValueError('Start date must not be after end date')
        return self
