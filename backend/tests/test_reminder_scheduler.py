"""The loop's order of work is load-bearing, and so is its right to be absent."""

from datetime import UTC, date, datetime, time, timedelta

import pytest
from app.core.config import settings
from app.modules.notifications.domain import ScheduledReminderStatus, as_utc
from app.modules.notifications.scheduler import ReminderScheduler, build_reminder_scheduler
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker
from tests.reminder_factories import (
    RecordingSender,
    add_rule,
    create_profile,
    create_task,
    queue_reminder,
    queued_reminders,
)

NOW = datetime(2026, 7, 26, 14, 0, tzinfo=UTC)
TODAY = date(2026, 7, 26)
YESTERDAY = date(2026, 7, 25)


@pytest.mark.asyncio
async def test_a_tick_drains_the_queue_before_it_rebuilds_the_window(
    session_factory: async_sessionmaker[AsyncSession],
) -> None:
    """Rebuilding first would delete the moment the server slept through, unanswered."""
    async with session_factory() as setup:
        profile = await create_profile(setup)
        task = await create_task(setup, profile=profile, day=TODAY, due_time=time(18, 0))
        rule = await add_rule(setup, profile=profile, task=task, offset_minutes=30)
        await queue_reminder(
            setup,
            profile=profile,
            rule=rule,
            target_day=YESTERDAY,
            fire_at=NOW - timedelta(hours=3),
        )
        await setup.commit()

    scheduler = ReminderScheduler(
        session_factory=session_factory, sender=RecordingSender(), tick_seconds=60
    )
    dispatched, materialized = await scheduler.tick(now=NOW)

    assert (dispatched.sent, dispatched.skipped) == (0, 1)
    assert materialized.created == 1
    async with session_factory() as check:
        assert [
            (reminder.target_day, reminder.status, as_utc(reminder.fire_at))
            for reminder in await queued_reminders(check)
        ] == [
            (YESTERDAY, ScheduledReminderStatus.SKIPPED, NOW - timedelta(hours=3)),
            (TODAY, ScheduledReminderStatus.PENDING, NOW),
        ]


def test_a_test_run_never_grows_a_background_loop(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(settings, "environment", "test")
    monkeypatch.setattr(settings, "enable_reminder_scheduler", True)

    assert build_reminder_scheduler() is None


def test_the_loop_can_be_switched_off_by_configuration(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(settings, "environment", "development")
    monkeypatch.setattr(settings, "enable_reminder_scheduler", False)

    assert build_reminder_scheduler() is None


def test_a_deployment_without_vapid_keys_still_runs_the_loop(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Without keys nothing leaves the browser, but the in-app card still fills."""
    monkeypatch.setattr(settings, "environment", "development")
    monkeypatch.setattr(settings, "enable_reminder_scheduler", True)
    monkeypatch.setattr(settings, "vapid_public_key", "")
    monkeypatch.setattr(settings, "vapid_private_key", "")

    assert build_reminder_scheduler() is not None
