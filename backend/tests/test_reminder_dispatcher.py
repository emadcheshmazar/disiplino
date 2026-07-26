"""Between queueing a moment and reaching it, the reason for it can disappear."""

from datetime import UTC, date, datetime, time, timedelta

import pytest
from app.modules.notifications.dispatcher import ReminderDispatcher
from app.modules.notifications.domain import ReminderItemType, ScheduledReminderStatus
from app.modules.notifications.models import PushSubscription, ScheduledReminder
from app.modules.notifications.push import PushOutcome, PushResult
from app.modules.notifications.repository import SQLAlchemyReminderSchedulingRepository
from app.modules.tasks.domain import TaskDayStatus
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from tests.reminder_factories import (
    RecordingSender,
    add_rule,
    add_subscription,
    create_profile,
    create_task,
    queue_reminder,
)

NOW = datetime(2026, 7, 26, 14, 0, tzinfo=UTC)
TODAY = date(2026, 7, 26)


async def dispatch(
    session: AsyncSession, sender: RecordingSender, now: datetime = NOW
) -> tuple[int, int, int]:
    result = await ReminderDispatcher(
        SQLAlchemyReminderSchedulingRepository(session), sender
    ).run(now=now)
    return result.sent, result.skipped, result.failed


@pytest.mark.asyncio
async def test_a_due_reminder_reaches_every_device_with_what_it_needs(
    session: AsyncSession,
) -> None:
    profile = await create_profile(session)
    task = await create_task(session, profile=profile, day=TODAY, due_time=time(18, 0))
    rule = await add_rule(session, profile=profile, task=task, offset_minutes=30)
    reminder = await queue_reminder(
        session, profile=profile, rule=rule, target_day=TODAY, fire_at=NOW
    )
    await add_subscription(session, profile=profile, endpoint="https://push.example/phone")
    await add_subscription(session, profile=profile, endpoint="https://push.example/laptop")
    sender = RecordingSender()

    assert await dispatch(session, sender) == (1, 0, 0)

    endpoints = sorted(endpoint for endpoint, _ in sender.deliveries)
    assert endpoints == ["https://push.example/laptop", "https://push.example/phone"]
    payload = sender.deliveries[0][1]
    assert payload.kind == ReminderItemType.TASK
    assert payload.title == "تسک"
    assert payload.offset_minutes == 30
    # The payload says when the item is due, not when the notification left.
    assert payload.due_at == NOW + timedelta(minutes=30)
    assert (payload.scheduled_id, payload.rule_id) == (reminder.id, rule.id)
    assert reminder.status == ScheduledReminderStatus.SENT


@pytest.mark.asyncio
async def test_a_reminder_is_claimed_once_even_when_the_tick_runs_again(
    session: AsyncSession,
) -> None:
    profile = await create_profile(session)
    task = await create_task(session, profile=profile, day=TODAY, due_time=time(18, 0))
    rule = await add_rule(session, profile=profile, task=task, offset_minutes=30)
    await queue_reminder(session, profile=profile, rule=rule, target_day=TODAY, fire_at=NOW)
    await add_subscription(session, profile=profile)
    sender = RecordingSender()

    assert await dispatch(session, sender) == (1, 0, 0)
    assert await dispatch(session, sender) == (0, 0, 0)

    assert len(sender.deliveries) == 1


@pytest.mark.asyncio
async def test_a_task_finished_before_its_moment_is_not_reminded(
    session: AsyncSession,
) -> None:
    profile = await create_profile(session)
    task = await create_task(
        session,
        profile=profile,
        day=TODAY,
        due_time=time(18, 0),
        day_status=TaskDayStatus.COMPLETED,
    )
    rule = await add_rule(session, profile=profile, task=task, offset_minutes=30)
    reminder = await queue_reminder(
        session, profile=profile, rule=rule, target_day=TODAY, fire_at=NOW
    )
    await add_subscription(session, profile=profile)
    sender = RecordingSender()

    assert await dispatch(session, sender) == (0, 1, 0)

    assert sender.deliveries == []
    assert reminder.status == ScheduledReminderStatus.SKIPPED
    assert reminder.last_error == "The item is already settled for this day."


@pytest.mark.asyncio
async def test_a_rule_switched_off_stops_the_moment_it_already_queued(
    session: AsyncSession,
) -> None:
    profile = await create_profile(session)
    task = await create_task(session, profile=profile, day=TODAY, due_time=time(18, 0))
    rule = await add_rule(session, profile=profile, task=task, offset_minutes=30)
    reminder = await queue_reminder(
        session, profile=profile, rule=rule, target_day=TODAY, fire_at=NOW
    )
    rule.is_enabled = False
    await session.flush()
    sender = RecordingSender()

    assert await dispatch(session, sender) == (0, 1, 0)

    assert sender.deliveries == []
    assert reminder.status == ScheduledReminderStatus.SKIPPED


@pytest.mark.asyncio
async def test_a_moment_the_server_slept_through_is_written_off(
    session: AsyncSession,
) -> None:
    """Two hours late reads as a bug rather than as a nudge."""
    profile = await create_profile(session)
    task = await create_task(session, profile=profile, day=TODAY, due_time=time(18, 0))
    rule = await add_rule(session, profile=profile, task=task, offset_minutes=30)
    reminder = await queue_reminder(
        session, profile=profile, rule=rule, target_day=TODAY, fire_at=NOW - timedelta(hours=2)
    )
    await add_subscription(session, profile=profile)
    sender = RecordingSender()

    assert await dispatch(session, sender) == (0, 1, 0)

    assert sender.deliveries == []
    assert reminder.status == ScheduledReminderStatus.SKIPPED
    assert reminder.last_error == "The reminder is older than the grace period."


@pytest.mark.asyncio
async def test_a_moment_a_few_minutes_late_still_goes_out(session: AsyncSession) -> None:
    profile = await create_profile(session)
    task = await create_task(session, profile=profile, day=TODAY, due_time=time(18, 0))
    rule = await add_rule(session, profile=profile, task=task, offset_minutes=30)
    await queue_reminder(
        session, profile=profile, rule=rule, target_day=TODAY, fire_at=NOW - timedelta(minutes=5)
    )
    await add_subscription(session, profile=profile)
    sender = RecordingSender()

    assert await dispatch(session, sender) == (1, 0, 0)


@pytest.mark.asyncio
async def test_a_device_that_answers_gone_is_forgotten(session: AsyncSession) -> None:
    profile = await create_profile(session)
    task = await create_task(session, profile=profile, day=TODAY, due_time=time(18, 0))
    rule = await add_rule(session, profile=profile, task=task, offset_minutes=30)
    reminder = await queue_reminder(
        session, profile=profile, rule=rule, target_day=TODAY, fire_at=NOW
    )
    await add_subscription(session, profile=profile)
    sender = RecordingSender(PushResult(PushOutcome.EXPIRED, "The push service answered 410."))

    assert await dispatch(session, sender) == (1, 0, 0)

    assert (await session.scalars(select(PushSubscription))).all() == []
    assert reminder.status == ScheduledReminderStatus.SENT


@pytest.mark.asyncio
async def test_a_reminder_no_device_accepted_still_reaches_the_in_app_card(
    session: AsyncSession,
) -> None:
    """The card is a delivery path of its own, and on iOS the only one with buttons."""
    profile = await create_profile(session)
    task = await create_task(session, profile=profile, day=TODAY, due_time=time(18, 0))
    rule = await add_rule(session, profile=profile, task=task, offset_minutes=30)
    reminder = await queue_reminder(
        session, profile=profile, rule=rule, target_day=TODAY, fire_at=NOW
    )
    subscription = await add_subscription(session, profile=profile)
    sender = RecordingSender(PushResult(PushOutcome.FAILED, "The push service timed out."))

    assert await dispatch(session, sender) == (1, 0, 0)

    assert reminder.status == ScheduledReminderStatus.SENT
    assert reminder.last_error == "The push service timed out."
    assert subscription.failure_count == 1


@pytest.mark.asyncio
async def test_a_reminder_of_an_item_that_is_gone_is_written_off(
    session: AsyncSession,
) -> None:
    profile = await create_profile(session)
    task = await create_task(session, profile=profile, day=TODAY, due_time=time(18, 0))
    rule = await add_rule(session, profile=profile, task=task, offset_minutes=30)
    reminder = await queue_reminder(
        session, profile=profile, rule=rule, target_day=TODAY, fire_at=NOW
    )
    await session.delete(task)
    await session.flush()
    sender = RecordingSender()

    assert await dispatch(session, sender) == (0, 1, 0)

    assert sender.deliveries == []
    settled = await session.get_one(ScheduledReminder, reminder.id)
    assert settled.status == ScheduledReminderStatus.SKIPPED
