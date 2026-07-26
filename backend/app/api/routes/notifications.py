"""Profile-scoped API for reminder settings, devices and the two reminder actions."""

from dataclasses import asdict
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status

from app.api.dependencies.identity import get_current_profile
from app.api.dependencies.notifications import get_notification_service, get_push_sender
from app.core.config import settings
from app.modules.identity.models import Profile
from app.modules.notifications.domain import (
    NotificationDomainError,
    PushSubscriptionNotFoundError,
    ReminderRuleNotFoundError,
    ReminderValidationError,
    ScheduledReminderNotFoundError,
)
from app.modules.notifications.push import PushSender
from app.modules.notifications.schemas import (
    DeletePushSubscriptionRequest,
    DueReminderResponse,
    NotificationSettingsResponse,
    PushSubscriptionRequest,
    PushSubscriptionResponse,
    ReminderRuleResponse,
    ScheduledReminderResponse,
    TestNotificationResponse,
    UpdateNotificationSettingsRequest,
    VapidPublicKeyResponse,
)
from app.modules.notifications.service import NotificationService

router = APIRouter()


def notification_error_to_http_exception(error: NotificationDomainError) -> HTTPException:
    if isinstance(
        error,
        ReminderRuleNotFoundError | ScheduledReminderNotFoundError | PushSubscriptionNotFoundError,
    ):
        return HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="The reminder was not found."
        )
    if isinstance(error, ReminderValidationError):
        return HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT, detail=str(error)
        )
    return HTTPException(status_code=status.HTTP_409_CONFLICT, detail=str(error))


@router.get("/settings", response_model=NotificationSettingsResponse)
async def get_notification_settings(
    profile: Annotated[Profile, Depends(get_current_profile)],
    service: Annotated[NotificationService, Depends(get_notification_service)],
) -> NotificationSettingsResponse:
    notification_settings = await service.get_settings(profile_id=profile.id)
    return NotificationSettingsResponse.model_validate(notification_settings)


@router.patch("/settings", response_model=NotificationSettingsResponse)
async def update_notification_settings(
    payload: UpdateNotificationSettingsRequest,
    profile: Annotated[Profile, Depends(get_current_profile)],
    service: Annotated[NotificationService, Depends(get_notification_service)],
) -> NotificationSettingsResponse:
    try:
        notification_settings = await service.update_settings(
            profile_id=profile.id,
            fields=set(payload.model_fields_set),
            timezone=payload.timezone,
            day_end_time=payload.day_end_time,
            push_enabled=payload.push_enabled,
            default_task_offsets=payload.default_task_offsets,
            default_habit_offsets=payload.default_habit_offsets,
            default_goal_offsets=payload.default_goal_offsets,
            locale=payload.locale,
        )
    except NotificationDomainError as error:
        raise notification_error_to_http_exception(error) from error
    return NotificationSettingsResponse.model_validate(notification_settings)


@router.get("/vapid-public-key", response_model=VapidPublicKeyResponse)
async def get_vapid_public_key(
    profile: Annotated[Profile, Depends(get_current_profile)],
) -> VapidPublicKeyResponse:
    return VapidPublicKeyResponse(public_key=settings.vapid_public_key or None)


@router.get("/subscriptions", response_model=list[PushSubscriptionResponse])
async def list_push_subscriptions(
    profile: Annotated[Profile, Depends(get_current_profile)],
    service: Annotated[NotificationService, Depends(get_notification_service)],
) -> list[PushSubscriptionResponse]:
    subscriptions = await service.list_subscriptions(profile_id=profile.id)
    return [
        PushSubscriptionResponse.model_validate(subscription) for subscription in subscriptions
    ]


@router.post(
    "/subscriptions", response_model=PushSubscriptionResponse, status_code=status.HTTP_201_CREATED
)
async def register_push_subscription(
    payload: PushSubscriptionRequest,
    profile: Annotated[Profile, Depends(get_current_profile)],
    service: Annotated[NotificationService, Depends(get_notification_service)],
) -> PushSubscriptionResponse:
    subscription = await service.register_subscription(
        profile_id=profile.id,
        provider=payload.provider,
        endpoint=payload.endpoint,
        p256dh_key=payload.p256dh_key,
        auth_key=payload.auth_key,
        user_agent=payload.user_agent,
    )
    return PushSubscriptionResponse.model_validate(subscription)


@router.delete("/subscriptions", status_code=status.HTTP_204_NO_CONTENT)
async def remove_push_subscription(
    payload: DeletePushSubscriptionRequest,
    profile: Annotated[Profile, Depends(get_current_profile)],
    service: Annotated[NotificationService, Depends(get_notification_service)],
) -> None:
    try:
        await service.remove_subscription(
            profile_id=profile.id, provider=payload.provider, endpoint=payload.endpoint
        )
    except NotificationDomainError as error:
        raise notification_error_to_http_exception(error) from error


@router.post("/test", response_model=TestNotificationResponse)
async def send_test_notification(
    profile: Annotated[Profile, Depends(get_current_profile)],
    service: Annotated[NotificationService, Depends(get_notification_service)],
    sender: Annotated[PushSender, Depends(get_push_sender)],
) -> TestNotificationResponse:
    """Push one notification right now, so a broken key or permission is visible.

    Every real reminder fails silently; without this the user would only learn
    that the browser said yes and the server still cannot reach them by missing
    a reminder that mattered.
    """
    report = await service.send_test_notification(
        profile_id=profile.id, sender=sender, title=profile.display_name
    )
    return TestNotificationResponse(
        devices=report.devices, delivered=report.delivered, detail=report.detail
    )


@router.get("/due", response_model=list[DueReminderResponse])
async def list_due_reminders(
    profile: Annotated[Profile, Depends(get_current_profile)],
    service: Annotated[NotificationService, Depends(get_notification_service)],
) -> list[DueReminderResponse]:
    """The reminders the in-app card should show.

    On iOS a notification carries no buttons at all, so this list is the only
    place both actions exist; it is a delivery path, not a fallback.
    """
    due_reminders = await service.list_due(profile_id=profile.id)
    return [DueReminderResponse(**asdict(reminder)) for reminder in due_reminders]


@router.post("/scheduled/{scheduled_id}/acknowledge", response_model=ScheduledReminderResponse)
async def acknowledge_reminder(
    scheduled_id: UUID,
    profile: Annotated[Profile, Depends(get_current_profile)],
    service: Annotated[NotificationService, Depends(get_notification_service)],
) -> ScheduledReminderResponse:
    """Close this one reminder; every later day of the same rule still fires."""
    try:
        scheduled = await service.acknowledge(profile_id=profile.id, scheduled_id=scheduled_id)
    except NotificationDomainError as error:
        raise notification_error_to_http_exception(error) from error
    return ScheduledReminderResponse.model_validate(scheduled)


@router.post("/rules/{rule_id}/disable", response_model=ReminderRuleResponse)
async def disable_reminder_rule(
    rule_id: UUID,
    profile: Annotated[Profile, Depends(get_current_profile)],
    service: Annotated[NotificationService, Depends(get_notification_service)],
) -> ReminderRuleResponse:
    """Silence this one offset for good, leaving the item's other offsets running."""
    try:
        rule = await service.disable_rule(profile_id=profile.id, rule_id=rule_id)
    except NotificationDomainError as error:
        raise notification_error_to_http_exception(error) from error
    return ReminderRuleResponse.model_validate(rule)
