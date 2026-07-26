"""Task lifecycle vocabulary and domain errors."""

from datetime import date
from enum import StrEnum


class TaskKind(StrEnum):
    ONE_OFF = "one_off"
    RECURRING = "recurring"


class RecurrenceSchedule(StrEnum):
    DAILY = "daily"
    WEEKLY = "weekly"


class TaskPriority(StrEnum):
    FROG = "frog"
    IMPORTANT = "important"
    NORMAL = "normal"


class TaskStatus(StrEnum):
    INBOX = "inbox"
    TODAY_OPEN = "today_open"
    REVIEW_PENDING = "review_pending"
    COMPLETED = "completed"
    NOT_COMPLETED = "not_completed"
    NOT_NEEDED = "not_needed"
    DELETED = "deleted"


class TaskDayStatus(StrEnum):
    OPEN = "open"
    COMPLETED = "completed"
    CLOSED_PENDING_REVIEW = "closed_pending_review"
    NOT_COMPLETED = "not_completed"
    NOT_NEEDED = "not_needed"


class TaskOccurrenceType(StrEnum):
    """Why a task is visible on a particular day."""

    SCHEDULED = "scheduled"
    CARRY_OVER = "carry_over"


class TaskResolution(StrEnum):
    COMPLETED = "completed"
    NOT_COMPLETED = "not_completed"
    NOT_NEEDED = "not_needed"


def is_scheduled_for_day(
    schedule: RecurrenceSchedule | None, weekdays: list[int], day: date
) -> bool:
    """Whether a recurring task's own schedule covers this day.

    The answer comes from the schedule alone, so a day can be read before any
    occurrence row exists for it.
    """
    return schedule == RecurrenceSchedule.DAILY or (
        schedule == RecurrenceSchedule.WEEKLY and day.weekday() in weekdays
    )


class TaskDomainError(Exception):
    """Base error for an invalid Task use case."""


class TaskNotFoundError(TaskDomainError):
    """Raised when a task does not belong to the active Profile."""


class TaskTransitionError(TaskDomainError):
    """Raised when an action is not valid for the task's lifecycle state."""


class TaskImageNotFoundError(TaskDomainError):
    """Raised when a task carries no readable photo."""
