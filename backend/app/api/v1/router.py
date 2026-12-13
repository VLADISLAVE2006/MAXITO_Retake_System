from fastapi import APIRouter
from app.api.v1.time_slots import router as time_slots_router

router = APIRouter(prefix='/api/v1')
router.include_router(time_slots_router)
