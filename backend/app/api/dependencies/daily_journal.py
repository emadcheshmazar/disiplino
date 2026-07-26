"""Request-scoped Daily Journal dependencies."""

from typing import Annotated

from fastapi import Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.database import get_db_session
from app.modules.daily_journal.repository import SQLAlchemyDailyJournalRepository
from app.modules.daily_journal.service import DailyJournalService


def get_daily_journal_service(
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> DailyJournalService:
    return DailyJournalService(SQLAlchemyDailyJournalRepository(session), settings.media_root)
