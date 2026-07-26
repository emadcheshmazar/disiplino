"""A reminder must point at the item's own moment, and keep pointing at it."""

from datetime import UTC, date, datetime, time, timedelta

import pytest
from app.modules.habits.domain import HabitSchedule
from app.modules.notifications.domain import ScheduledReminderStatus, as_utc
from app.modules.notifications.materializer import ReminderMaterializer
from app.modules.notifications.models import NotificationSettings, ScheduledReminder
from app.modules.notifications.repository import SQLAlchemyReminderSchedulingRepository
from app.modules.tasks.domain import TaskDayStatus
from sqlalchemy.ext.asyncio import AsyncSession
from tests.reminder_factories import (
    add_rule,
    create_goal,
    create_habit,
    create_profile,
    create_task,
    log_habit,
    queued_reminders,
)

#: A Sunday morning, 09:30 in Tehran, so the window covers the rest of today and
#: all of tomorrow.
NOW = datetime(2026, 7, 26, 6, 0, tzinfo=UTC)
TODAY = date(2026, 7, 26)
TOMORROW = date(2026, 7, 27)


async def materialize(session: AsyncSession, now: datetime = NOW) -> None:
    await ReminderMaterializer(SQLAlchemyReminderSchedulingRepository(session)).run(now=now)


async def moments(session: AsyncSession) -> list[tuple[date, datetime]]:
    return [
        (reminder.target_day, as_utc(reminder.fire_at))
        for reminder in await queued_reminders(session)
    ]


@pytest.mark.asyncio
async def test_a_task_with_a_time_of_its_own_fires_that_long_before_it(
    session: AsyncSession,
) -> None:
    profile = await create_profile(session)
    task = await create_task(session, profile=profile, day=TODAY, due_time=time(18, 0))
    await add_rule(session, profile=profile, task=task, offset_minutes=30)

    await materialize(session)

    # 18:00 in Tehran is 14:30 UTC, and the reminder is half an hour before it.
    assert await moments(session) == [(TODAY, datetime(2026, 7, 26, 14, 0, tzinfo=UTC))]


@pytest.mark.asyncio
async def test_an_item_without_a_time_falls_back_to_the_end_of_the_day(
    session: AsyncSession,
) -> None:
    profile = await create_profile(session, day_end_time=time(22, 0))
    habit = await create_habit(session, profile=profile)
    await add_rule(session, profile=profile, habit=habit, offset_minutes=60)

    await materialize(session)

    # 22:00 in Tehran is 18:30 UTC; an hour earlier is 17:30, on both days the
    # window reaches.
    assert await moments(session) == [
        (TODAY, datetime(2026, 7, 26, 17, 30, tzinfo=UTC)),
        (TOMORROW, datetime(2026, 7, 27, 17, 30, tzinfo=UTC)),
    ]


@pytest.mark.asyncio
async def test_a_weekly_habit_is_only_queued_on_its_own_weekday(session: AsyncSession) -> None:
    profile = await create_profile(session)
    # Monday is 0, and the Monday inside the window is the 27th.
    habit = await create_habit(
        session, profile=profile, schedule=HabitSchedule.WEEKLY, weekdays=[0]
    )
    await add_rule(session, profile=profile, habit=habit, offset_minutes=60)

    await materialize(session)

    assert [day for day, _ in await moments(session)] == [TOMORROW]


@pytest.mark.asyncio
async def test_moving_a_task_corrects_the_moment_already_queued(session: AsyncSession) -> None:
    """No other module announces the change, so the next pass has to notice it."""
    profile = await create_profile(session)
    task = await create_task(session, profile=profile, day=TODAY, due_time=time(18, 0))
    await add_rule(session, profile=profile, task=task, offset_minutes=30)
    await materialize(session)
    queued_before = await queued_reminders(session)

    task.due_time = time(20, 0)
    await session.flush()
    await materialize(session)

    queued_after = await queued_reminders(session)
    assert [reminder.id for reminder in queued_after] == [
        reminder.id for reminder in queued_before
    ]
    assert as_utc(queued_after[0].fire_at) == datetime(2026, 7, 26, 16, 0, tzinfo=UTC)


@pytest.mark.asyncio
async def test_a_day_that_loses_an_hour_keeps_the_local_end_of_day(
    session: AsyncSession,
) -> None:
    """Europe/Berlin moves to summer time overnight on 2026-03-29."""
    profile = await create_profile(
        session, timezone="Europe/Berlin", day_end_time=time(22, 0)
    )
    habit = await create_habit(session, profile=profile)
    await add_rule(session, profile=profile, habit=habit, offset_minutes=0)

    await materialize(session, datetime(2026, 3, 28, 8, 0, tzinfo=UTC))

    # Both reminders land at 22:00 local, which is a different UTC moment on each
    # side of the shift.
    assert await moments(session) == [
        (date(2026, 3, 28), datetime(2026, 3, 28, 21, 0, tzinfo=UTC)),
        (date(2026, 3, 29), datetime(2026, 3, 29, 20, 0, tzinfo=UTC)),
    ]


@pytest.mark.asyncio
async def test_a_goal_is_queued_only_once_its_own_distance_arrives(
    session: AsyncSession,
) -> None:
    """A week before is measured from the goal, not from today."""
    profile = await create_profile(session)
    near = await create_goal(session, profile=profile, target_date=date(2026, 8, 2), title="نزدیک")
    far = await create_goal(session, profile=profile, target_date=date(2026, 9, 1), title="دور")
    await add_rule(session, profile=profile, goal=near, offset_minutes=10_080)
    await add_rule(session, profile=profile, goal=far, offset_minutes=10_080)

    await materialize(session)

    assert await moments(session) == [
        (date(2026, 8, 2), datetime(2026, 7, 26, 18, 30, tzinfo=UTC))
    ]


@pytest.mark.asyncio
async def test_a_day_that_is_already_settled_is_never_queued(session: AsyncSession) -> None:
    profile = await create_profile(session)
    done = await create_task(
        session,
        profile=profile,
        day=TODAY,
        due_time=time(18, 0),
        day_status=TaskDayStatus.COMPLETED,
    )
    habit = await create_habit(session, profile=profile)
    await log_habit(session, profile=profile, habit=habit, day=TODAY)
    await log_habit(session, profile=profile, habit=habit, day=TOMORROW)
    await add_rule(session, profile=profile, task=done, offset_minutes=30)
    await add_rule(session, profile=profile, habit=habit, offset_minutes=60)

    await materialize(session)

    assert await moments(session) == []


@pytest.mark.asyncio
async def test_a_moment_that_lost_its_anchor_leaves_the_queue(session: AsyncSession) -> None:
    profile = await create_profile(session)
    task = await create_task(session, profile=profile, day=TODAY, due_time=time(18, 0))
    await add_rule(session, profile=profile, task=task, offset_minutes=30)
    await materialize(session)
    assert len(await queued_reminders(session)) == 1

    task.archived_at = NOW
    await session.flush()
    await materialize(session)

    assert await queued_reminders(session) == []


@pytest.mark.asyncio
async def test_turning_notifications_off_empties_the_queue(session: AsyncSession) -> None:
    profile = await create_profile(session)
    habit = await create_habit(session, profile=profile)
    await add_rule(session, profile=profile, habit=habit, offset_minutes=60)
    await materialize(session)
    assert await queued_reminders(session) != []

    notification_settings = await session.get_one(NotificationSettings, profile.id)
    notification_settings.push_enabled = False
    await session.flush()
    await materialize(session)

    assert await queued_reminders(session) == []


@pytest.mark.asyncio
async def test_a_moment_already_sent_is_not_queued_a_second_time(
    session: AsyncSession,
) -> None:
    """Rebuilding the window must not resurrect a day that already had its answer."""
    profile = await create_profile(session)
    task = await create_task(session, profile=profile, day=TODAY, due_time=time(18, 0))
    rule = await add_rule(session, profile=profile, task=task, offset_minutes=30)
    session.add(
        ScheduledReminder(
            profile_id=profile.id,
            rule_id=rule.id,
            target_day=TODAY,
            fire_at=NOW - timedelta(minutes=5),
            status=ScheduledReminderStatus.SENT,
            sent_at=NOW,
        )
    )
    await session.flush()

    await materialize(session)

    assert [reminder.status for reminder in await queued_reminders(session)] == [
        ScheduledReminderStatus.SENT
    ]
