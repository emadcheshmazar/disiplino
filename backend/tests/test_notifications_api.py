"""The two actions on a notification mean different things, and must stay different."""

from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from datetime import UTC, date, datetime, time, timedelta

import pytest
from app.api.dependencies.identity import get_current_profile
from app.api.dependencies.notifications import get_notification_service, get_push_sender
from app.main import app
from app.modules.identity.models import Profile
from app.modules.notifications.domain import ScheduledReminderStatus
from app.modules.notifications.models import PushSubscription, ReminderRule, ScheduledReminder
from app.modules.notifications.push import PushOutcome, PushResult, ReminderPayload
from app.modules.notifications.repository import SQLAlchemyNotificationRepository
from app.modules.notifications.service import NotificationService
from httpx import ASGITransport, AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession
from tests.reminder_factories import (
    add_rule,
    add_subscription,
    create_profile,
    create_task,
    queue_reminder,
)

NOW = datetime(2026, 7, 26, 14, 0, tzinfo=UTC)
TODAY = date(2026, 7, 26)
TOMORROW = date(2026, 7, 27)


class StubSender:
    def __init__(self, result: PushResult) -> None:
        self._result = result

    @property
    def is_configured(self) -> bool:
        return True

    async def send(
        self, *, subscription: PushSubscription, payload: ReminderPayload
    ) -> PushResult:
        return self._result


@asynccontextmanager
async def api(
    session: AsyncSession, profile: Profile, sender: StubSender | None = None
) -> AsyncIterator[AsyncClient]:
    app.dependency_overrides[get_current_profile] = lambda: profile
    app.dependency_overrides[get_notification_service] = lambda: NotificationService(
        SQLAlchemyNotificationRepository(session)
    )
    if sender is not None:
        app.dependency_overrides[get_push_sender] = lambda: sender
    try:
        async with AsyncClient(
            transport=ASGITransport(app=app), base_url="http://testserver"
        ) as client:
            yield client
    finally:
        app.dependency_overrides.clear()


@pytest.mark.asyncio
async def test_acknowledging_closes_one_instance_and_leaves_the_rule_running(
    session: AsyncSession,
) -> None:
    profile = await create_profile(session)
    task = await create_task(session, profile=profile, day=TODAY, due_time=time(18, 0))
    rule = await add_rule(session, profile=profile, task=task, offset_minutes=30)
    delivered = await queue_reminder(
        session,
        profile=profile,
        rule=rule,
        target_day=TODAY,
        fire_at=NOW,
        status=ScheduledReminderStatus.SENT,
    )
    upcoming = await queue_reminder(
        session,
        profile=profile,
        rule=rule,
        target_day=TOMORROW,
        fire_at=NOW + timedelta(days=1),
    )

    async with api(session, profile) as client:
        response = await client.post(
            f"/api/v1/notifications/scheduled/{delivered.id}/acknowledge"
        )
        # The same tap can arrive from the notification and from the card.
        again = await client.post(f"/api/v1/notifications/scheduled/{delivered.id}/acknowledge")

    assert response.status_code == 200
    assert again.status_code == 200
    assert response.json()["acknowledged_at"] == again.json()["acknowledged_at"]
    assert delivered.acknowledged_at is not None
    assert rule.is_enabled is True
    assert upcoming.status == ScheduledReminderStatus.PENDING


@pytest.mark.asyncio
async def test_switching_off_one_offset_leaves_the_others_running(
    session: AsyncSession,
) -> None:
    profile = await create_profile(session)
    task = await create_task(session, profile=profile, day=TOMORROW, due_time=time(18, 0))
    half_an_hour = await add_rule(session, profile=profile, task=task, offset_minutes=30)
    a_day = await add_rule(session, profile=profile, task=task, offset_minutes=1_440)
    silenced = await queue_reminder(
        session, profile=profile, rule=half_an_hour, target_day=TOMORROW, fire_at=NOW
    )
    kept = await queue_reminder(
        session, profile=profile, rule=a_day, target_day=TOMORROW, fire_at=NOW
    )

    async with api(session, profile) as client:
        response = await client.post(f"/api/v1/notifications/rules/{half_an_hour.id}/disable")
        again = await client.post(f"/api/v1/notifications/rules/{half_an_hour.id}/disable")

    assert response.status_code == 200
    assert again.status_code == 200
    assert response.json()["is_enabled"] is False
    assert half_an_hour.disabled_at is not None
    # The rule stays visible so its chip can be switched back on.
    assert await session.get(ReminderRule, half_an_hour.id) is not None
    assert await session.get(ScheduledReminder, silenced.id) is None
    assert a_day.is_enabled is True
    assert await session.get(ScheduledReminder, kept.id) is not None


@pytest.mark.asyncio
async def test_a_reminder_of_another_profile_is_not_found(session: AsyncSession) -> None:
    owner = await create_profile(session)
    stranger = await create_profile(session)
    task = await create_task(session, profile=owner, day=TODAY, due_time=time(18, 0))
    rule = await add_rule(session, profile=owner, task=task, offset_minutes=30)
    reminder = await queue_reminder(
        session,
        profile=owner,
        rule=rule,
        target_day=TODAY,
        fire_at=NOW,
        status=ScheduledReminderStatus.SENT,
    )

    async with api(session, stranger) as client:
        acknowledge = await client.post(
            f"/api/v1/notifications/scheduled/{reminder.id}/acknowledge"
        )
        disable = await client.post(f"/api/v1/notifications/rules/{rule.id}/disable")

    assert acknowledge.status_code == 404
    assert disable.status_code == 404
    assert rule.is_enabled is True


@pytest.mark.asyncio
async def test_the_due_list_carries_only_what_is_still_waiting_for_a_decision(
    session: AsyncSession,
) -> None:
    profile = await create_profile(session)
    task = await create_task(
        session, profile=profile, title="خرید", day=TODAY, due_time=time(18, 0)
    )
    rule = await add_rule(session, profile=profile, task=task, offset_minutes=30)
    waiting = await queue_reminder(
        session,
        profile=profile,
        rule=rule,
        target_day=TODAY,
        fire_at=datetime.now(UTC) - timedelta(minutes=10),
        status=ScheduledReminderStatus.SENT,
    )
    answered = await queue_reminder(
        session,
        profile=profile,
        rule=rule,
        target_day=TOMORROW,
        fire_at=datetime.now(UTC) - timedelta(minutes=5),
        status=ScheduledReminderStatus.SENT,
    )
    answered.acknowledged_at = datetime.now(UTC)
    await session.flush()

    async with api(session, profile) as client:
        response = await client.get("/api/v1/notifications/due")

    assert response.status_code == 200
    body = response.json()
    assert [entry["scheduled_id"] for entry in body] == [str(waiting.id)]
    assert body[0]["title"] == "خرید"
    assert body[0]["offset_minutes"] == 30


@pytest.mark.asyncio
async def test_an_item_cannot_carry_more_than_five_reminders(session: AsyncSession) -> None:
    profile = await create_profile(session)

    async with api(session, profile) as client:
        response = await client.patch(
            "/api/v1/notifications/settings",
            json={"default_task_offsets": [0, 5, 10, 15, 30, 60]},
        )

    assert response.status_code == 422


@pytest.mark.asyncio
async def test_a_timezone_the_server_cannot_resolve_is_rejected(
    session: AsyncSession,
) -> None:
    """A silently wrong zone would move every anchor of the profile."""
    profile = await create_profile(session)

    async with api(session, profile) as client:
        response = await client.patch(
            "/api/v1/notifications/settings", json={"timezone": "Mars/Olympus"}
        )

    assert response.status_code == 422


@pytest.mark.asyncio
async def test_a_test_notification_reports_what_it_could_actually_reach(
    session: AsyncSession,
) -> None:
    """Without this the user only learns push is broken by missing a reminder."""
    profile = await create_profile(session)
    await add_subscription(session, profile=profile)
    sender = StubSender(PushResult(PushOutcome.FAILED, "The push service answered 403."))

    async with api(session, profile, sender) as client:
        response = await client.post("/api/v1/notifications/test")

    assert response.status_code == 200
    assert response.json() == {
        "devices": 1,
        "delivered": 0,
        "detail": "The push service answered 403.",
    }


@pytest.mark.asyncio
async def test_a_test_notification_to_a_gone_device_forgets_it(
    session: AsyncSession,
) -> None:
    profile = await create_profile(session)
    subscription = await add_subscription(session, profile=profile)
    sender = StubSender(PushResult(PushOutcome.EXPIRED, "The push service answered 410."))

    async with api(session, profile, sender) as client:
        response = await client.post("/api/v1/notifications/test")

    assert response.status_code == 200
    assert response.json()["delivered"] == 0
    assert await session.get(PushSubscription, subscription.id) is None
