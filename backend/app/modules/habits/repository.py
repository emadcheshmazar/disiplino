"""Persistence boundary for Habit use cases."""

from datetime import date
from typing import Protocol, cast
from uuid import UUID

from app.modules.habits.models import Habit, HabitLog
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession


class HabitRepository(Protocol):
    async def create_habit(self, habit: Habit) -> Habit: ...

    async def get_habit(self, *, profile_id: UUID, habit_id: UUID) -> Habit | None: ...

    async def get_habit_by_id(self, *, profile_id: UUID, habit_id: UUID) -> Habit | None: ...

    async def list_active_habits(self, *, profile_id: UUID) -> list[Habit]: ...

    async def get_log(self, *, habit_id: UUID, day: date) -> HabitLog | None: ...

    async def create_log(self, log: HabitLog) -> HabitLog: ...

    async def list_completed_log_days(self, *, habit_id: UUID, until_day: date) -> set[date]: ...

    async def flush(self) -> None: ...


class SQLAlchemyHabitRepository:
    def __init__(self, session: AsyncSession) -> None:
        self._session = session

    async def create_habit(self, habit: Habit) -> Habit:
        self._session.add(habit)
        await self._session.flush()
        await self._session.refresh(habit)
        return habit

    async def get_habit(self, *, profile_id: UUID, habit_id: UUID) -> Habit | None:
        statement = select(Habit).where(
            Habit.profile_id == profile_id, Habit.id == habit_id, Habit.is_active.is_(True)
        )
        return cast(Habit | None, await self._session.scalar(statement))

    async def get_habit_by_id(self, *, profile_id: UUID, habit_id: UUID) -> Habit | None:
        statement = select(Habit).where(Habit.profile_id == profile_id, Habit.id == habit_id)
        return cast(Habit | None, await self._session.scalar(statement))

    async def list_active_habits(self, *, profile_id: UUID) -> list[Habit]:
        statement = (
            select(Habit)
            .where(Habit.profile_id == profile_id, Habit.is_active.is_(True))
            .order_by(Habit.created_at.asc())
        )
        return list((await self._session.scalars(statement)).all())

    async def get_log(self, *, habit_id: UUID, day: date) -> HabitLog | None:
        statement = select(HabitLog).where(
            HabitLog.habit_id == habit_id,
            HabitLog.day == day,
            HabitLog.deleted_at.is_(None),
        )
        return cast(HabitLog | None, await self._session.scalar(statement))

    async def create_log(self, log: HabitLog) -> HabitLog:
        self._session.add(log)
        await self._session.flush()
        await self._session.refresh(log)
        return log

    async def list_completed_log_days(self, *, habit_id: UUID, until_day: date) -> set[date]:
        statement = select(HabitLog.day).where(
            HabitLog.habit_id == habit_id,
            HabitLog.day <= until_day,
            HabitLog.is_completed.is_(True),
            HabitLog.deleted_at.is_(None),
        )
        return set((await self._session.scalars(statement)).all())

    async def flush(self) -> None:
        await self._session.flush()
