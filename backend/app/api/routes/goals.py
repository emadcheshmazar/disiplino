from collections.abc import Sequence
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.responses import FileResponse

from app.api.dependencies.goals import get_goal_service
from app.api.dependencies.identity import get_current_profile
from app.api.dependencies.notifications import get_notification_service
from app.modules.goals.models import Goal
from app.modules.goals.schemas import GoalImageRequest, GoalRequest, GoalResponse
from app.modules.goals.service import GoalImageNotFoundError, GoalService
from app.modules.identity.models import Profile
from app.modules.media.images import ImageValidationError
from app.modules.notifications.domain import NotificationDomainError, ReminderItemType
from app.modules.notifications.models import ReminderRule
from app.modules.notifications.schemas import ReminderRuleResponse
from app.modules.notifications.service import NotificationService

router = APIRouter()


def reminder_error_to_http_exception(error: NotificationDomainError) -> HTTPException:
    return HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=str(error))


def goal_response(goal: Goal, rules: Sequence[ReminderRule]) -> GoalResponse:
    active_actions = [action for action in goal.actions if action.deleted_at is None]
    return GoalResponse.model_validate(goal).model_copy(
        update={
            "actions": active_actions,
            "reminders": ReminderRuleResponse.from_rules(rules),
        }
    )


async def goal_with_reminders(
    notifications: NotificationService, profile_id: UUID, goal: Goal
) -> GoalResponse:
    """Serialize a goal with its reminders, keeping the two services apart."""
    rules = await notifications.list_item_rules(
        profile_id=profile_id, item_type=ReminderItemType.GOAL, item_id=goal.id
    )
    return goal_response(goal, rules)


@router.get("", response_model=list[GoalResponse])
async def list_goals(
    profile: Annotated[Profile, Depends(get_current_profile)],
    service: Annotated[GoalService, Depends(get_goal_service)],
    notifications: Annotated[NotificationService, Depends(get_notification_service)],
    today_only: bool = False,
) -> list[GoalResponse]:
    goals = await service.list(profile_id=profile.id, today_only=today_only)
    rules = await notifications.rules_by_item(
        profile_id=profile.id,
        item_type=ReminderItemType.GOAL,
        item_ids=[goal.id for goal in goals],
    )
    return [goal_response(goal, rules[goal.id]) for goal in goals]


@router.post("", response_model=GoalResponse, status_code=status.HTTP_201_CREATED)
async def create_goal(
    payload: GoalRequest,
    profile: Annotated[Profile, Depends(get_current_profile)],
    service: Annotated[GoalService, Depends(get_goal_service)],
    notifications: Annotated[NotificationService, Depends(get_notification_service)],
) -> GoalResponse:
    try:
        goal = await service.create(profile_id=profile.id, payload=payload)
    except ValueError as error:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=str(error)) from error
    try:
        rules = await notifications.sync_item_rules(
            profile_id=profile.id,
            item_type=ReminderItemType.GOAL,
            item_id=goal.id,
            payload=payload.reminders,
            use_defaults=True,
        )
    except NotificationDomainError as error:
        raise reminder_error_to_http_exception(error) from error
    return goal_response(goal, rules)


@router.patch("/{goal_id}", response_model=GoalResponse)
async def update_goal(
    goal_id: UUID,
    payload: GoalRequest,
    profile: Annotated[Profile, Depends(get_current_profile)],
    service: Annotated[GoalService, Depends(get_goal_service)],
    notifications: Annotated[NotificationService, Depends(get_notification_service)],
) -> GoalResponse:
    try:
        goal = await service.update(profile_id=profile.id, goal_id=goal_id, payload=payload)
    except ValueError as error:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(error)) from error
    try:
        rules = await notifications.sync_item_rules(
            profile_id=profile.id,
            item_type=ReminderItemType.GOAL,
            item_id=goal.id,
            payload=payload.reminders if "reminders" in payload.model_fields_set else None,
        )
    except NotificationDomainError as error:
        raise reminder_error_to_http_exception(error) from error
    return goal_response(goal, rules)


@router.post("/{goal_id}/complete", response_model=GoalResponse)
async def complete_goal(
    goal_id: UUID,
    profile: Annotated[Profile, Depends(get_current_profile)],
    service: Annotated[GoalService, Depends(get_goal_service)],
    notifications: Annotated[NotificationService, Depends(get_notification_service)],
) -> GoalResponse:
    try:
        goal = await service.complete(profile_id=profile.id, goal_id=goal_id)
    except ValueError as error:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(error)) from error
    return await goal_with_reminders(notifications, profile.id, goal)


@router.post("/{goal_id}/reopen", response_model=GoalResponse)
async def reopen_goal(
    goal_id: UUID,
    profile: Annotated[Profile, Depends(get_current_profile)],
    service: Annotated[GoalService, Depends(get_goal_service)],
    notifications: Annotated[NotificationService, Depends(get_notification_service)],
) -> GoalResponse:
    try:
        goal = await service.reopen(profile_id=profile.id, goal_id=goal_id)
    except ValueError as error:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(error)) from error
    return await goal_with_reminders(notifications, profile.id, goal)


@router.put("/{goal_id}/image", response_model=GoalResponse)
async def set_goal_image(
    goal_id: UUID,
    payload: GoalImageRequest,
    profile: Annotated[Profile, Depends(get_current_profile)],
    service: Annotated[GoalService, Depends(get_goal_service)],
    notifications: Annotated[NotificationService, Depends(get_notification_service)],
) -> GoalResponse:
    try:
        goal = await service.set_image(
            profile_id=profile.id, goal_id=goal_id, data_url=payload.data_url
        )
    except ImageValidationError as error:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=str(error)
        ) from error
    except ValueError as error:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(error)) from error
    return await goal_with_reminders(notifications, profile.id, goal)


@router.get("/{goal_id}/image")
async def get_goal_image(
    goal_id: UUID,
    profile: Annotated[Profile, Depends(get_current_profile)],
    service: Annotated[GoalService, Depends(get_goal_service)],
) -> FileResponse:
    try:
        content_type, path = await service.get_image_file(profile_id=profile.id, goal_id=goal_id)
    except (GoalImageNotFoundError, ValueError) as error:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Goal image was not found."
        ) from error
    return FileResponse(path, media_type=content_type)


@router.delete("/{goal_id}/image", response_model=GoalResponse)
async def delete_goal_image(
    goal_id: UUID,
    profile: Annotated[Profile, Depends(get_current_profile)],
    service: Annotated[GoalService, Depends(get_goal_service)],
    notifications: Annotated[NotificationService, Depends(get_notification_service)],
) -> GoalResponse:
    try:
        goal = await service.delete_image(profile_id=profile.id, goal_id=goal_id)
    except ValueError as error:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(error)) from error
    return await goal_with_reminders(notifications, profile.id, goal)


@router.delete("/{goal_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_goal(
    goal_id: UUID,
    profile: Annotated[Profile, Depends(get_current_profile)],
    service: Annotated[GoalService, Depends(get_goal_service)],
) -> None:
    try:
        await service.delete(profile_id=profile.id, goal_id=goal_id)
    except ValueError as error:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(error)) from error
