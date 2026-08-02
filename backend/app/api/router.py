from fastapi import APIRouter

from app.api.routes.auth import router as auth_router
from app.api.routes.calendar import router as calendar_router
from app.api.routes.daily_journal import router as daily_journal_router
from app.api.routes.feature_requests import router as feature_requests_router
from app.api.routes.goals import router as goals_router
from app.api.routes.habits import router as habits_router
from app.api.routes.health import router as health_router
from app.api.routes.labels import router as labels_router
from app.api.routes.notifications import router as notifications_router
from app.api.routes.profiles import router as profiles_router
from app.api.routes.reports import router as reports_router
from app.api.routes.sync import router as sync_router
from app.api.routes.tasks import router as tasks_router

api_router = APIRouter()
api_router.include_router(health_router, tags=["health"])
api_router.include_router(auth_router, prefix="/auth", tags=["auth"])
api_router.include_router(profiles_router, prefix="/profiles", tags=["profiles"])
api_router.include_router(labels_router, prefix="/labels", tags=["labels"])
api_router.include_router(habits_router, prefix="/habits", tags=["habits"])
api_router.include_router(goals_router, prefix="/goals", tags=["goals"])
api_router.include_router(reports_router, prefix="/reports", tags=["reports"])
api_router.include_router(calendar_router, prefix="/calendar", tags=["calendar"])
api_router.include_router(daily_journal_router, prefix="/daily-entries", tags=["daily-journal"])
api_router.include_router(notifications_router, prefix="/notifications", tags=["notifications"])
api_router.include_router(sync_router, prefix="/sync", tags=["sync"])
api_router.include_router(tasks_router, prefix="/tasks", tags=["tasks"])
api_router.include_router(
    feature_requests_router, prefix="/feature-requests", tags=["feature-requests"]
)
