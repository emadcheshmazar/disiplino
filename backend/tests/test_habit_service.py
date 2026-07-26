from datetime import UTC, date, datetime
from decimal import Decimal
from uuid import UUID, uuid4

import pytest
from app.modules.habits.domain import HabitSchedule
from app.modules.habits.models import Habit, HabitLog
from app.modules.habits.service import HabitService


class InMemoryHabitRepository:
    def __init__(self) -> None:
        self.habits: dict[UUID, Habit] = {}
        self.logs: list[HabitLog] = []

    async def create_habit(self, habit: Habit) -> Habit:
        habit.id = uuid4()
        habit.created_at = datetime.now(UTC)
        self.habits[habit.id] = habit
        return habit

    async def get_habit(self, *, profile_id: UUID, habit_id: UUID) -> Habit | None:
        habit = self.habits.get(habit_id)
        if habit is None or habit.profile_id != profile_id or not habit.is_active:
            return None
        return habit

    async def list_active_habits(self, *, profile_id: UUID) -> list[Habit]:
        return [
            habit
            for habit in self.habits.values()
            if habit.profile_id == profile_id and habit.is_active
        ]

    async def get_log(self, *, habit_id: UUID, day: date) -> HabitLog | None:
        return next((log for log in self.logs if log.habit_id == habit_id and log.day == day), None)

    async def create_log(self, log: HabitLog) -> HabitLog:
        log.id = uuid4()
        self.logs.append(log)
        return log

    async def list_completed_log_days(self, *, habit_id: UUID, until_day: date) -> set[date]:
        return {
            log.day
            for log in self.logs
            if log.habit_id == habit_id and log.day <= until_day and log.is_completed
        }

    async def flush(self) -> None:
        return None


@pytest.mark.asyncio
async def test_measured_habit_requires_minimum_value_and_calculates_streak() -> None:
    repository = InMemoryHabitRepository()
    service = HabitService(repository)
    profile_id = uuid4()
    yesterday = date(2026, 7, 20)
    today = date(2026, 7, 21)
    habit = await service.create(
        profile_id=profile_id,
        title="مطالعه",
        schedule=HabitSchedule.DAILY,
        weekdays=[],
        minimum_value=Decimal("10"),
        unit="دقیقه",
    )

    _, first_log, first_streak = await service.record(
        profile_id=profile_id,
        habit_id=habit.id,
        day=yesterday,
        is_completed=True,
        value=Decimal("12"),
    )
    _, second_log, second_streak = await service.record(
        profile_id=profile_id, habit_id=habit.id, day=today, is_completed=True, value=Decimal("8")
    )

    assert first_log.is_completed and first_streak == 1
    assert not second_log.is_completed and second_streak == 0

    _, completed_log, streak = await service.record(
        profile_id=profile_id, habit_id=habit.id, day=today, is_completed=True, value=Decimal("10")
    )
    assert completed_log.is_completed
    assert streak == 2


@pytest.mark.asyncio
async def test_weekly_habit_only_appears_on_selected_days() -> None:
    service = HabitService(InMemoryHabitRepository())
    profile_id = uuid4()
    await service.create(
        profile_id=profile_id,
        title="ورزش",
        schedule=HabitSchedule.WEEKLY,
        weekdays=[0, 2],
        minimum_value=None,
        unit=None,
    )

    assert len(await service.list_today(profile_id=profile_id, day=date(2026, 7, 20))) == 1
    assert await service.list_today(profile_id=profile_id, day=date(2026, 7, 21)) == []


@pytest.mark.asyncio
async def test_heatmap_keeps_unscheduled_days_distinct_from_missed_days() -> None:
    service = HabitService(InMemoryHabitRepository())
    profile_id = uuid4()
    habit = await service.create(
        profile_id=profile_id,
        title="پیاده‌روی",
        schedule=HabitSchedule.WEEKLY,
        weekdays=[0, 2],
        minimum_value=None,
        unit=None,
    )
    await service.record(
        profile_id=profile_id,
        habit_id=habit.id,
        day=date(2026, 7, 20),
        is_completed=True,
        value=None,
    )

    _, history = await service.heatmap(
        profile_id=profile_id, habit_id=habit.id, until_day=date(2026, 7, 22), days=3
    )

    assert history == [
        (date(2026, 7, 20), True, True),
        (date(2026, 7, 21), False, False),
        (date(2026, 7, 22), True, False),
    ]
