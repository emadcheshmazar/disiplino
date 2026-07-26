"""Request-scoped Habit dependencies."""

from typing import Annotated

from fastapi import Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db_session
from app.modules.habits.repository import SQLAlchemyHabitRepository
from app.modules.habits.service import HabitService


def get_habit_service(session: Annotated[AsyncSession, Depends(get_db_session)]) -> HabitService:
    return HabitService(SQLAlchemyHabitRepository(session))
