"""Reminder vocabulary, the pure anchor rules and domain errors."""

from dataclasses import dataclass
from datetime import UTC, date, datetime, time, timedelta
from enum import StrEnum
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

DEFAULT_TIMEZONE = "Asia/Tehran"
DEFAULT_DAY_END_TIME = time(22, 0)
DEFAULT_LOCALE = "fa"

#: A reminder is a distance to the item's own anchor, so five of them are enough
#: to cover "a day before" and "half an hour before" without becoming a feed.
MAX_RULES_PER_ITEM = 5
#: A year, which keeps a mistyped goal offset from scheduling a reminder forever.
MAX_OFFSET_MINUTES = 527_040

DEFAULT_TASK_OFFSETS = [30]
DEFAULT_HABIT_OFFSETS = [30]
DEFAULT_GOAL_OFFSETS = [10_080]

#: A reminder whose moment passed while the server was down is dropped instead of
#: arriving late, because a late reminder reads as a bug rather than a nudge.
DISPATCH_GRACE = timedelta(minutes=15)
#: How far ahead the queue is built.  Two days is long enough that a restart or a
#: slow tick cannot lose a reminder, and short enough that the queue keeps
#: following an item the user keeps moving.
MATERIALIZATION_HORIZON = timedelta(hours=48)
#: How far back the in-app card looks, so reopening the app after a few hours
#: still shows the reminder that was delivered while it was closed.
DUE_CARD_WINDOW = timedelta(hours=12)


class ReminderItemType(StrEnum):
    TASK = "task"
    HABIT = "habit"
    GOAL = "goal"


class ScheduledReminderStatus(StrEnum):
    PENDING = "pending"
    SENDING = "sending"
    SENT = "sent"
    SKIPPED = "skipped"
    FAILED = "failed"


class PushProvider(StrEnum):
    """Where a device is reachable.

    Web Push is the only provider the app speaks today; the column exists from the
    start so adding FCM later is a row, not a migration of every subscription.
    """

    WEB_PUSH = "web_push"
    FCM = "fcm"
    APNS = "apns"


@dataclass(frozen=True, slots=True)
class ProfileClock:
    """The context one profile's anchors are read in.

    A profile that never opened the notification panel has no settings row, and
    scheduling must not create one, so the defaults travel as a value instead.
    """

    timezone: str = DEFAULT_TIMEZONE
    day_end_time: time = DEFAULT_DAY_END_TIME
    push_enabled: bool = True


class NotificationDomainError(Exception):
    """Base error for an invalid notification use case."""


class ReminderRuleNotFoundError(NotificationDomainError):
    """Raised when a reminder rule is not owned by the active Profile."""


class ScheduledReminderNotFoundError(NotificationDomainError):
    """Raised when a scheduled reminder is not owned by the active Profile."""


class PushSubscriptionNotFoundError(NotificationDomainError):
    """Raised when a device is not subscribed under the active Profile."""


class ReminderValidationError(NotificationDomainError):
    """Raised when offsets, a timezone or a subscription are not usable."""


def validate_offsets(offsets: list[int]) -> list[int]:
    """Normalize the offsets of one item into a sorted, unique, bounded list."""
    normalized = sorted(set(offsets))
    if any(offset < 0 or offset > MAX_OFFSET_MINUTES for offset in normalized):
        raise ReminderValidationError("A reminder offset must be between 0 minutes and a year.")
    if len(normalized) > MAX_RULES_PER_ITEM:
        raise ReminderValidationError(
            f"An item can carry at most {MAX_RULES_PER_ITEM} reminders."
        )
    return normalized


def validate_timezone(name: str) -> str:
    """Reject a timezone the server cannot resolve, so anchors never silently drift."""
    try:
        ZoneInfo(name)
    except (ZoneInfoNotFoundError, ValueError) as error:
        raise ReminderValidationError("The timezone is not a known IANA zone.") from error
    return name


def anchor_at(*, day: date, due_time: time | None, day_end_time: time, timezone: str) -> datetime:
    """The moment a reminder counts back from, in UTC.

    The anchor is derived from the item instead of being asked for separately, so
    moving a task's date or time moves every one of its reminders with it.  An
    item with no time of its own lands on the profile's end of day.
    """
    local_moment = datetime.combine(day, due_time or day_end_time, tzinfo=ZoneInfo(timezone))
    return local_moment.astimezone(UTC)


def fire_at(anchor: datetime, offset_minutes: int) -> datetime:
    return anchor - timedelta(minutes=offset_minutes)


def as_utc(moment: datetime) -> datetime:
    """Read a stored timestamp as the UTC moment it was written as.

    Every timestamp this module writes is UTC-aware, but SQLite keeps no offset
    and hands it back naive, which would make arithmetic against `now` raise.
    """
    return moment if moment.tzinfo is not None else moment.replace(tzinfo=UTC)


def default_offsets(item_type: ReminderItemType) -> list[int]:
    if item_type == ReminderItemType.TASK:
        return list(DEFAULT_TASK_OFFSETS)
    if item_type == ReminderItemType.HABIT:
        return list(DEFAULT_HABIT_OFFSETS)
    return list(DEFAULT_GOAL_OFFSETS)
