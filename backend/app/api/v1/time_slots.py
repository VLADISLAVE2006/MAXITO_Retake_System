from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.models import TimeSlot
from app.schemas.time_slot import TimeSlotRead

router = APIRouter()


@router.get('/time-slots', response_model=list[TimeSlotRead])
def list_time_slots(db: Session = Depends(get_db)):
    return db.scalars(select(TimeSlot).order_by(TimeSlot.para_number)).all()
