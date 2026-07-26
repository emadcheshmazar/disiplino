"""Request-scoped notification dependencies."""

from functools import lru_cache
from typing import Annotated

from fastapi import Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.database import get_db_session
from app.modules.notifications.push import PushSender, WebPushSender
from app.modules.notifications.repository import SQLAlchemyNotificationRepository
from app.modules.notifications.service import NotificationService


def get_notification_service(
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> NotificationService:
    return NotificationService(SQLAlchemyNotificationRepository(session))


@lru_cache
def get_push_sender() -> PushSender:
    """The one sender the app keeps, since it holds nothing but the VAPID keys."""
    return WebPushSender(
        public_key=settings.vapid_public_key,
        private_key=settings.vapid_private_key,
        subject=settings.vapid_subject,
    )
