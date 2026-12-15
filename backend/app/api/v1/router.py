from fastapi import APIRouter
from app.api.v1.time_slots import router as time_slots_router

from app.api.v1.auth import router as auth_router
from app.api.v1.student import router as student_router
from app.api.v1.teacher import router as teacher_router
from app.api.v1.admin import router as admin_router

router = APIRouter(prefix='/api/v1')
router.include_router(time_slots_router)
router.include_router(auth_router)
router.include_router(student_router)
router.include_router(teacher_router)
router.include_router(admin_router)

from app.api.v1.registrations import router as registrations_router
router.include_router(registrations_router)

from app.api.v1.recommendations import router as recommendations_router
router.include_router(recommendations_router)

from app.api.v1.teacher_recommendations import router as teacher_recommendations_router
router.include_router(teacher_recommendations_router)

from app.api.v1.calendars import router as calendars_router
router.include_router(calendars_router)
