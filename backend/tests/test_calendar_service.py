"""The calendar must show a repeat on a day nobody has opened yet."""

from datetime import UTC, date, datetime, timedelta
from uuid import uuid4

import pytest
from app.modules.calendar.service import CalendarHistoryService
from app.modules.daily_journal.models import DailyEntry, DailyPhoto
from app.modules.identity.models import Profile
from app.modules.tasks.domain import (
    RecurrenceSchedule,
    TaskDayStatus,
    TaskKind,
    TaskOccurrenceType,
    TaskPriority,
    TaskStatus,
)
from app.modules.tasks.models import Task, TaskOccurrence
from sqlalchemy.ext.asyncio import AsyncSession

MONDAY = date(2026, 7, 6)
SUNDAY = MONDAY + timedelta(days=6)


async def create_profile(session: AsyncSession) -> Profile:
    profile = Profile(display_name="عماد", token_hash=uuid4().hex)
    session.add(profile)
    await session.flush()
    return profile


async def create_recurring_task(
    session: AsyncSession,
    *,
    profile: Profile,
    title: str,
    schedule: RecurrenceSchedule,
    weekdays: list[int] | None = None,
    start: date = MONDAY,
    end: date | None = None,
) -> Task:
    task = Task(
        profile_id=profile.id,
        kind=TaskKind.RECURRING,
        title=title,
        priority=TaskPriority.NORMAL,
        status=TaskStatus.TODAY_OPEN,
        recurrence_schedule=schedule,
        recurrence_weekdays=weekdays,
        recurrence_start=start,
        recurrence_end=end,
    )
    session.add(task)
    await session.flush()
    return task


async def day_counts(session: AsyncSession, profile: Profile) -> dict[date, int]:
    month = await CalendarHistoryService(session).range(
        profile_id=profile.id, start=MONDAY, end=SUNDAY
    )
    return {day.day: day.task_count for day in month.days}


@pytest.mark.asyncio
async def test_a_daily_task_fills_every_day_without_any_stored_occurrence(
    session: AsyncSession,
) -> None:
    profile = await create_profile(session)
    await create_recurring_task(
        session, profile=profile, title="ورزش", schedule=RecurrenceSchedule.DAILY
    )

    counts = await day_counts(session, profile)

    assert set(counts.values()) == {1}


@pytest.mark.asyncio
async def test_a_weekly_task_only_lands_on_its_own_weekdays(session: AsyncSession) -> None:
    profile = await create_profile(session)
    # Monday is 0 and Wednesday is 2 in the weekday numbering the API speaks.
    await create_recurring_task(
        session,
        profile=profile,
        title="جلسه",
        schedule=RecurrenceSchedule.WEEKLY,
        weekdays=[0, 2],
    )

    counts = await day_counts(session, profile)

    assert [day for day, count in counts.items() if count] == [MONDAY, MONDAY + timedelta(days=2)]


@pytest.mark.asyncio
async def test_a_recorded_day_is_not_repeated_by_the_projection(session: AsyncSession) -> None:
    profile = await create_profile(session)
    task = await create_recurring_task(
        session, profile=profile, title="ورزش", schedule=RecurrenceSchedule.DAILY
    )
    session.add(
        TaskOccurrence(
            profile_id=profile.id,
            task_id=task.id,
            day=MONDAY,
            occurrence_type=TaskOccurrenceType.SCHEDULED,
            status=TaskDayStatus.COMPLETED,
        )
    )
    await session.flush()

    month = await CalendarHistoryService(session).range(
        profile_id=profile.id, start=MONDAY, end=SUNDAY
    )
    monday = next(day for day in month.days if day.day == MONDAY)
    detail = await CalendarHistoryService(session).day_detail(profile_id=profile.id, day=MONDAY)

    assert monday.task_count == 1
    assert monday.completed_task_count == 1
    assert [(entry.status, entry.is_planned) for entry in detail.tasks] == [
        (TaskDayStatus.COMPLETED, False)
    ]


@pytest.mark.asyncio
async def test_a_planned_day_is_marked_so_it_is_not_read_as_history(
    session: AsyncSession,
) -> None:
    profile = await create_profile(session)
    await create_recurring_task(
        session, profile=profile, title="ورزش", schedule=RecurrenceSchedule.DAILY
    )

    detail = await CalendarHistoryService(session).day_detail(profile_id=profile.id, day=SUNDAY)

    assert [(entry.title, entry.is_planned) for entry in detail.tasks] == [("ورزش", True)]


@pytest.mark.asyncio
async def test_the_projection_stays_inside_the_recurrence_window(session: AsyncSession) -> None:
    profile = await create_profile(session)
    await create_recurring_task(
        session,
        profile=profile,
        title="ورزش",
        schedule=RecurrenceSchedule.DAILY,
        start=MONDAY + timedelta(days=1),
        end=MONDAY + timedelta(days=3),
    )

    counts = await day_counts(session, profile)

    assert [day for day, count in counts.items() if count] == [
        MONDAY + timedelta(days=offset) for offset in (1, 2, 3)
    ]


@pytest.mark.asyncio
async def test_a_day_summary_carries_the_oldest_journal_photo_as_its_cover(
    session: AsyncSession,
) -> None:
    profile = await create_profile(session)
    entry = DailyEntry(profile_id=profile.id, day=MONDAY, note="یادداشت")
    session.add(entry)
    await session.flush()
    first = DailyPhoto(
        entry_id=entry.id,
        profile_id=profile.id,
        storage_key=f"journal/{profile.id}/first.png",
        content_type="image/png",
        created_at=datetime(2026, 7, 6, 8, tzinfo=UTC),
    )
    later = DailyPhoto(
        entry_id=entry.id,
        profile_id=profile.id,
        storage_key=f"journal/{profile.id}/later.png",
        content_type="image/png",
        created_at=datetime(2026, 7, 6, 20, tzinfo=UTC),
    )
    session.add_all([first, later])
    await session.flush()

    month = await CalendarHistoryService(session).range(
        profile_id=profile.id, start=MONDAY, end=SUNDAY
    )
    monday = next(day for day in month.days if day.day == MONDAY)
    tuesday = next(day for day in month.days if day.day == MONDAY + timedelta(days=1))

    assert monday.has_journal is True
    assert monday.journal_photo_id == first.id
    assert tuesday.has_journal is False
    assert tuesday.journal_photo_id is None


@pytest.mark.asyncio
async def test_a_note_without_a_photo_is_still_marked_on_the_day(session: AsyncSession) -> None:
    profile = await create_profile(session)
    session.add(DailyEntry(profile_id=profile.id, day=MONDAY, note="فقط متن"))
    await session.flush()

    month = await CalendarHistoryService(session).range(
        profile_id=profile.id, start=MONDAY, end=SUNDAY
    )
    monday = next(day for day in month.days if day.day == MONDAY)

    assert monday.has_journal is True
    assert monday.journal_photo_id is None


@pytest.mark.asyncio
async def test_an_archived_or_deleted_task_stops_being_projected(session: AsyncSession) -> None:
    profile = await create_profile(session)
    archived = await create_recurring_task(
        session, profile=profile, title="آرشیو", schedule=RecurrenceSchedule.DAILY
    )
    deleted = await create_recurring_task(
        session, profile=profile, title="حذف", schedule=RecurrenceSchedule.DAILY
    )
    archived.archived_at = datetime(2026, 7, 6, tzinfo=UTC)
    deleted.status = TaskStatus.DELETED
    await session.flush()

    counts = await day_counts(session, profile)

    assert set(counts.values()) == {0}
