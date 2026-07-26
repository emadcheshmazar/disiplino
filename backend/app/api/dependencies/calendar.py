"""Request-scoped Calendar History dependency."""

from typing import Annotated

from fastapi import Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db_session
from app.modules.calendar.service import CalendarHistoryService


def get_calendar_history_service(
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> CalendarHistoryService:
    return CalendarHistoryService(session)
