from datetime import date, timedelta
from typing import Annotated

from fastapi import APIRouter, Depends
from pydantic import BaseModel
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.dependencies.identity import get_current_profile
from app.core.database import get_db_session
from app.modules.daily_journal.models import DailyEntry
from app.modules.habits.models import HabitLog
from app.modules.identity.models import Profile
from app.modules.tasks.domain import TaskDayStatus
from app.modules.tasks.models import TaskOccurrence

router = APIRouter()


class WeeklyReportResponse(BaseModel):
    start_day: date
    end_day: date
    completed_task_count: int
    task_count: int
    completed_habit_count: int
    habit_log_count: int
    journal_day_count: int


@router.get("/weekly", response_model=WeeklyReportResponse)
async def weekly_report(
    until: date,
    profile: Annotated[Profile, Depends(get_current_profile)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> WeeklyReportResponse:
    start = until - timedelta(days=6)
    task_counts = await session.execute(
        select(
            func.count(TaskOccurrence.id),
            func.count().filter(TaskOccurrence.status == TaskDayStatus.COMPLETED),
        ).where(TaskOccurrence.profile_id == profile.id, TaskOccurrence.day.between(start, until))
    )
    habit_counts = await session.execute(
        select(func.count(HabitLog.id), func.count().filter(HabitLog.is_completed.is_(True))).where(
            HabitLog.profile_id == profile.id, HabitLog.day.between(start, until)
        )
    )
    journal_count = await session.scalar(
        select(func.count(DailyEntry.id)).where(
            DailyEntry.profile_id == profile.id, DailyEntry.day.between(start, until)
        )
    )
    task_total, task_completed = task_counts.one()
    habit_total, habit_completed = habit_counts.one()
    return WeeklyReportResponse(
        start_day=start,
        end_day=until,
        task_count=task_total,
        completed_task_count=task_completed,
        habit_log_count=habit_total,
        completed_habit_count=habit_completed,
        journal_day_count=journal_count or 0,
    )
