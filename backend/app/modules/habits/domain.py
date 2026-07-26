"""Habit scheduling vocabulary and domain rules."""

from datetime import date, timedelta
from decimal import Decimal
from enum import StrEnum


class HabitSchedule(StrEnum):
    DAILY = "daily"
    WEEKLY = "weekly"


class HabitDomainError(Exception):
    """Base error for an invalid Habit use case."""


class HabitNotFoundError(HabitDomainError):
    """Raised when a Habit is not owned by the active Profile."""


class HabitValidationError(HabitDomainError):
    """Raised when schedule or value rules are invalid."""


def validate_weekdays(schedule: HabitSchedule, weekdays: list[int]) -> list[int]:
    normalized = sorted(set(weekdays))
    if schedule == HabitSchedule.DAILY:
        return []
    if not normalized or any(day < 0 or day > 6 for day in normalized):
        raise HabitValidationError("A weekly habit needs one or more valid weekdays.")
    return normalized


def is_scheduled_for_day(schedule: HabitSchedule, weekdays: list[int], day: date) -> bool:
    return schedule == HabitSchedule.DAILY or day.weekday() in weekdays


def previous_scheduled_day(schedule: HabitSchedule, weekdays: list[int], before_day: date) -> date:
    candidate = before_day - timedelta(days=1)
    while not is_scheduled_for_day(schedule, weekdays, candidate):
        candidate -= timedelta(days=1)
    return candidate


def completion_from_value(minimum_value: Decimal | None, value: Decimal | None) -> bool:
    if minimum_value is None:
        return True
    if value is None:
        raise HabitValidationError("A value is required for this habit.")
    return value >= minimum_value
