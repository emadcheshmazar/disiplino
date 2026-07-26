"""The loop that keeps the reminder queue current and drains it."""

import asyncio
import logging
from contextlib import suppress
from datetime import datetime

from app.core.config import settings
from app.core.database import AsyncSessionFactory
from app.modules.notifications.dispatcher import DispatchResult, ReminderDispatcher
from app.modules.notifications.materializer import MaterializationResult, ReminderMaterializer
from app.modules.notifications.push import (
    CompositePushSender,
    FcmSender,
    PushSender,
    WebPushSender,
)
from app.modules.notifications.repository import SQLAlchemyReminderSchedulingRepository
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

logger = logging.getLogger(__name__)


class ReminderScheduler:
    """One asyncio task, one tick, one transaction."""

    def __init__(
        self,
        *,
        session_factory: async_sessionmaker[AsyncSession],
        sender: PushSender,
        tick_seconds: int,
    ) -> None:
        self._session_factory = session_factory
        self._sender = sender
        self._tick_seconds = tick_seconds
        self._task: asyncio.Task[None] | None = None
        self._stopping = asyncio.Event()

    async def start(self) -> None:
        if self._task is not None:
            return
        self._stopping.clear()
        self._task = asyncio.create_task(self._run_forever(), name="reminder-scheduler")

    async def stop(self) -> None:
        if self._task is None:
            return
        self._stopping.set()
        self._task.cancel()
        with suppress(asyncio.CancelledError):
            await self._task
        self._task = None

    async def tick(
        self, *, now: datetime | None = None
    ) -> tuple[DispatchResult, MaterializationResult]:
        """Deliver first, then rebuild the window.

        The order is what lets the materializer treat every remaining pending row
        as a future one: a moment that has already passed was either sent or
        written off moments earlier, so rebuilding cannot delete it unsent.
        """
        async with self._session_factory() as session:
            repository = SQLAlchemyReminderSchedulingRepository(session)
            dispatched = await ReminderDispatcher(repository, self._sender).run(now=now)
            materialized = await ReminderMaterializer(repository).run(now=now)
            await session.commit()
        return dispatched, materialized

    async def _run_forever(self) -> None:
        while not self._stopping.is_set():
            try:
                await self.tick()
            except asyncio.CancelledError:
                raise
            except Exception:
                # One bad tick must not end reminders until the next deploy.
                logger.exception("A reminder tick failed; the loop continues.")
            with suppress(TimeoutError):
                await asyncio.wait_for(self._stopping.wait(), timeout=self._tick_seconds)


def build_reminder_scheduler() -> ReminderScheduler | None:
    """The scheduler this deployment should run, or nothing when it should not."""
    if settings.environment == "test" or not settings.enable_reminder_scheduler:
        return None
    sender = CompositePushSender(
        web_push=WebPushSender(
            public_key=settings.vapid_public_key,
            private_key=settings.vapid_private_key,
            subject=settings.vapid_subject,
        ),
        fcm=FcmSender(
            project_id=settings.fcm_project_id,
            service_account_json=settings.fcm_service_account_json,
        ),
    )
    if not sender.is_configured:
        logger.warning(
            "Neither VAPID nor FCM credentials are set: reminders will only reach the"
            " in-app card, and no notification can arrive while the app is closed."
        )
    return ReminderScheduler(
        session_factory=AsyncSessionFactory,
        sender=sender,
        tick_seconds=settings.reminder_tick_seconds,
    )
