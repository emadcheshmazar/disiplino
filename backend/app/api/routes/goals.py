from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.responses import FileResponse

from app.api.dependencies.goals import get_goal_service
from app.api.dependencies.identity import get_current_profile
from app.modules.goals.schemas import GoalImageRequest, GoalRequest, GoalResponse
from app.modules.goals.service import GoalImageNotFoundError, GoalService
from app.modules.identity.models import Profile
from app.modules.media.images import ImageValidationError

router = APIRouter()


@router.get("", response_model=list[GoalResponse])
async def list_goals(
    profile: Annotated[Profile, Depends(get_current_profile)],
    service: Annotated[GoalService, Depends(get_goal_service)],
    today_only: bool = False,
) -> list[GoalResponse]:
    goals = await service.list(profile_id=profile.id, today_only=today_only)
    return [GoalResponse.model_validate(goal) for goal in goals]


@router.post("", response_model=GoalResponse, status_code=status.HTTP_201_CREATED)
async def create_goal(
    payload: GoalRequest,
    profile: Annotated[Profile, Depends(get_current_profile)],
    service: Annotated[GoalService, Depends(get_goal_service)],
) -> GoalResponse:
    try:
        goal = await service.create(profile_id=profile.id, payload=payload)
    except ValueError as error:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=str(error)) from error
    return GoalResponse.model_validate(goal)


@router.patch("/{goal_id}", response_model=GoalResponse)
async def update_goal(
    goal_id: UUID,
    payload: GoalRequest,
    profile: Annotated[Profile, Depends(get_current_profile)],
    service: Annotated[GoalService, Depends(get_goal_service)],
) -> GoalResponse:
    try:
        goal = await service.update(profile_id=profile.id, goal_id=goal_id, payload=payload)
    except ValueError as error:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(error)) from error
    return GoalResponse.model_validate(goal)


@router.post("/{goal_id}/complete", response_model=GoalResponse)
async def complete_goal(
    goal_id: UUID,
    profile: Annotated[Profile, Depends(get_current_profile)],
    service: Annotated[GoalService, Depends(get_goal_service)],
) -> GoalResponse:
    try:
        goal = await service.complete(profile_id=profile.id, goal_id=goal_id)
    except ValueError as error:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(error)) from error
    return GoalResponse.model_validate(goal)


@router.post("/{goal_id}/reopen", response_model=GoalResponse)
async def reopen_goal(
    goal_id: UUID,
    profile: Annotated[Profile, Depends(get_current_profile)],
    service: Annotated[GoalService, Depends(get_goal_service)],
) -> GoalResponse:
    try:
        goal = await service.reopen(profile_id=profile.id, goal_id=goal_id)
    except ValueError as error:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(error)) from error
    return GoalResponse.model_validate(goal)


@router.put("/{goal_id}/image", response_model=GoalResponse)
async def set_goal_image(
    goal_id: UUID,
    payload: GoalImageRequest,
    profile: Annotated[Profile, Depends(get_current_profile)],
    service: Annotated[GoalService, Depends(get_goal_service)],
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
    return GoalResponse.model_validate(goal)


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
) -> GoalResponse:
    try:
        goal = await service.delete_image(profile_id=profile.id, goal_id=goal_id)
    except ValueError as error:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(error)) from error
    return GoalResponse.model_validate(goal)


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
