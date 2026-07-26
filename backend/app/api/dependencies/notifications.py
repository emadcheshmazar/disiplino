"""Request-scoped notification dependencies."""

from functools import lru_cache
from typing import Annotated

from fastapi import Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.database import get_db_session
from app.modules.notifications.push import (
    CompositePushSender,
    FcmSender,
    PushSender,
    WebPushSender,
)
from app.modules.notifications.repository import SQLAlchemyNotificationRepository
from app.modules.notifications.service import NotificationService


def get_notification_service(
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> NotificationService:
    return NotificationService(SQLAlchemyNotificationRepository(session))


@lru_cache
def get_push_sender() -> PushSender:
    """One composite sender; each subscription picks Web Push or FCM itself."""
    return CompositePushSender(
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
