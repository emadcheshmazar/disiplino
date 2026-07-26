"""Integration coverage for GET /sync/snapshot."""

from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from datetime import UTC, date, datetime
from uuid import uuid4

import pytest
from app.api.dependencies.identity import get_current_profile
from app.api.dependencies.sync import get_sync_service
from app.core.database import get_db_session
from app.main import app
from app.modules.habits.domain import HabitSchedule
from app.modules.habits.models import Habit, HabitLog
from app.modules.identity.models import Profile
from app.modules.sync.repository import SyncSnapshotRepository
from app.modules.sync.service import SyncService
from app.modules.tasks.domain import TaskKind, TaskPriority, TaskStatus
from app.modules.tasks.models import Label, Subtask, Task
from httpx import ASGITransport, AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession


@asynccontextmanager
async def api(session: AsyncSession, profile: Profile) -> AsyncIterator[AsyncClient]:
    app.dependency_overrides[get_current_profile] = lambda: profile
    app.dependency_overrides[get_sync_service] = lambda: SyncService(
        SyncSnapshotRepository(session)
    )
    app.dependency_overrides[get_db_session] = lambda: session
    try:
        async with AsyncClient(
            transport=ASGITransport(app=app), base_url="http://testserver"
        ) as client:
            yield client
    finally:
        app.dependency_overrides.clear()


@pytest.mark.asyncio
async def test_sync_snapshot_includes_live_and_tombstoned_rows(
    session: AsyncSession,
) -> None:
    now = datetime.now(UTC)
    profile = Profile(
        id=uuid4(),
        display_name="عماد",
        token_hash="sync-token-hash",
        created_at=now,
        updated_at=now,
    )
    session.add(profile)
    await session.flush()

    live_label = Label(profile_id=profile.id, title="کار", color="#112233")
    dead_label = Label(
        profile_id=profile.id, title="قدیمی", color="#445566", deleted_at=now
    )
    task = Task(
        profile_id=profile.id,
        kind=TaskKind.ONE_OFF,
        title="کار امروز",
        priority=TaskPriority.NORMAL,
        status=TaskStatus.INBOX,
        deleted_at=None,
    )
    session.add_all([live_label, dead_label, task])
    await session.flush()

    live_subtask = Subtask(task_id=task.id, title="گام ۱", position=0)
    dead_subtask = Subtask(
        task_id=task.id, title="گام حذف‌شده", position=1, deleted_at=now
    )
    habit = Habit(
        profile_id=profile.id,
        title="ورزش",
        schedule=HabitSchedule.DAILY,
        weekdays=[],
        is_active=True,
    )
    session.add_all([live_subtask, dead_subtask, habit])
    await session.flush()

    habit_log = HabitLog(
        habit_id=habit.id,
        profile_id=profile.id,
        day=date(2026, 7, 26),
        is_completed=True,
        deleted_at=now,
    )
    session.add(habit_log)
    await session.commit()

    async with api(session, profile) as client:
        response = await client.get("/api/v1/sync/snapshot")

    assert response.status_code == 200
    body = response.json()
    assert body["profile"]["id"] == str(profile.id)
    assert {label["title"] for label in body["labels"]} == {"کار", "قدیمی"}
    assert any(label["deleted_at"] is not None for label in body["labels"])
    assert {subtask["title"] for subtask in body["subtasks"]} == {"گام ۱", "گام حذف‌شده"}
    assert len(body["tasks"]) == 1
    assert body["tasks"][0]["title"] == "کار امروز"
    assert len(body["habits"]) == 1
    assert len(body["habit_logs"]) == 1
    assert body["habit_logs"][0]["deleted_at"] is not None
    assert body["notification_settings"] is None
    assert body["reminder_rules"] == []
