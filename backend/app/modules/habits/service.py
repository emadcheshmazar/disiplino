"""Application use cases for Habits and their daily logs."""

from datetime import date, timedelta
from decimal import Decimal
from uuid import UUID

from app.modules.habits.domain import (
    HabitDomainError,
    HabitNotFoundError,
    HabitSchedule,
    completion_from_value,
    is_scheduled_for_day,
    previous_scheduled_day,
    validate_weekdays,
)
from app.modules.habits.models import Habit, HabitLog
from app.modules.habits.repository import HabitRepository


class HabitService:
    def __init__(self, repository: HabitRepository) -> None:
        self._repository = repository

    async def create(
        self,
        *,
        profile_id: UUID,
        title: str,
        schedule: HabitSchedule,
        weekdays: list[int],
        minimum_value: Decimal | None,
        unit: str | None,
        client_id: UUID | None = None,
    ) -> Habit:
        if client_id is not None:
            existing = await self._repository.get_habit_by_id(
                profile_id=profile_id, habit_id=client_id
            )
            if existing is not None:
                return existing
        return await self._repository.create_habit(
            Habit(
                **({"id": client_id} if client_id is not None else {}),
                profile_id=profile_id,
                title=title,
                schedule=schedule,
                weekdays=validate_weekdays(schedule, weekdays),
                minimum_value=minimum_value,
                unit=unit,
                is_active=True,
            )
        )

    async def list_today(
        self, *, profile_id: UUID, day: date
    ) -> list[tuple[Habit, HabitLog | None, int]]:
        habits = await self._repository.list_active_habits(profile_id=profile_id)
        scheduled_habits = [
            habit for habit in habits if is_scheduled_for_day(habit.schedule, habit.weekdays, day)
        ]
        result: list[tuple[Habit, HabitLog | None, int]] = []
        for habit in scheduled_habits:
            log = await self._repository.get_log(habit_id=habit.id, day=day)
            streak = await self._calculate_streak(habit=habit, until_day=day)
            result.append((habit, log, streak))
        return result

    async def record(
        self,
        *,
        profile_id: UUID,
        habit_id: UUID,
        day: date,
        is_completed: bool,
        value: Decimal | None,
    ) -> tuple[Habit, HabitLog, int]:
        habit = await self._get_habit(profile_id=profile_id, habit_id=habit_id)
        if not is_scheduled_for_day(habit.schedule, habit.weekdays, day):
            raise HabitDomainError("This habit is not scheduled for the selected day.")
        completed = completion_from_value(habit.minimum_value, value) if is_completed else False
        log = await self._repository.get_log(habit_id=habit.id, day=day)
        if log is None:
            log = await self._repository.create_log(
                HabitLog(
                    habit_id=habit.id,
                    profile_id=profile_id,
                    day=day,
                    is_completed=completed,
                    value=value if is_completed else None,
                )
            )
        else:
            log.is_completed = completed
            log.value = value if is_completed else None
            await self._repository.flush()
        return habit, log, await self._calculate_streak(habit=habit, until_day=day)

    async def update(
        self,
        *,
        profile_id: UUID,
        habit_id: UUID,
        fields: set[str],
        title: str | None,
        schedule: HabitSchedule | None,
        weekdays: list[int] | None,
        minimum_value: Decimal | None,
        unit: str | None,
    ) -> Habit:
        habit = await self._get_habit(profile_id=profile_id, habit_id=habit_id)
        next_schedule = (
            schedule if "schedule" in fields and schedule is not None else habit.schedule
        )
        next_weekdays = (
            weekdays if "weekdays" in fields and weekdays is not None else habit.weekdays
        )
        habit.weekdays = validate_weekdays(next_schedule, next_weekdays)
        habit.schedule = next_schedule
        if "title" in fields:
            habit.title = title or ""
        if "minimum_value" in fields:
            habit.minimum_value = minimum_value
            if minimum_value is None:
                habit.unit = None
        if "unit" in fields:
            habit.unit = unit
        await self._repository.flush()
        return habit

    async def list_active(self, *, profile_id: UUID) -> list[Habit]:
        return await self._repository.list_active_habits(profile_id=profile_id)

    async def heatmap(
        self, *, profile_id: UUID, habit_id: UUID, until_day: date, days: int
    ) -> tuple[Habit, list[tuple[date, bool, bool]]]:
        habit = await self._get_habit(profile_id=profile_id, habit_id=habit_id)
        completed_days = await self._repository.list_completed_log_days(
            habit_id=habit.id, until_day=until_day
        )
        history = []
        for offset in range(days - 1, -1, -1):
            current_day = until_day - timedelta(days=offset)
            scheduled = is_scheduled_for_day(habit.schedule, habit.weekdays, current_day)
            history.append((current_day, scheduled, scheduled and current_day in completed_days))
        return habit, history

    async def archive(self, *, profile_id: UUID, habit_id: UUID) -> None:
        habit = await self._get_habit(profile_id=profile_id, habit_id=habit_id)
        habit.is_active = False
        await self._repository.flush()

    async def _get_habit(self, *, profile_id: UUID, habit_id: UUID) -> Habit:
        habit = await self._repository.get_habit(profile_id=profile_id, habit_id=habit_id)
        if habit is None:
            raise HabitNotFoundError
        return habit

    async def _calculate_streak(self, *, habit: Habit, until_day: date) -> int:
        completed_days = await self._repository.list_completed_log_days(
            habit_id=habit.id, until_day=until_day
        )
        anchor = until_day
        if not is_scheduled_for_day(habit.schedule, habit.weekdays, anchor):
            anchor = previous_scheduled_day(
                habit.schedule, habit.weekdays, anchor + date.resolution
            )
        streak = 0
        candidate = anchor
        while candidate in completed_days:
            streak += 1
            candidate = previous_scheduled_day(habit.schedule, habit.weekdays, candidate)
        return streak
