"""Profile-scoped label API owned by the Task domain."""

from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status

from app.api.dependencies.identity import get_current_profile
from app.api.dependencies.tasks import get_task_service
from app.modules.identity.models import Profile
from app.modules.tasks.domain import TaskDomainError, TaskNotFoundError
from app.modules.tasks.schemas import (
    CreateLabelRequest,
    LabelResponse,
    UpdateLabelRequest,
)
from app.modules.tasks.service import TaskService

router = APIRouter()


def label_error_to_http_exception(error: TaskDomainError) -> HTTPException:
    if isinstance(error, TaskNotFoundError):
        return HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Label was not found.")
    return HTTPException(status_code=status.HTTP_409_CONFLICT, detail=str(error))


@router.get("", response_model=list[LabelResponse])
async def list_labels(
    profile: Annotated[Profile, Depends(get_current_profile)],
    service: Annotated[TaskService, Depends(get_task_service)],
) -> list[LabelResponse]:
    labels = await service.list_labels(profile_id=profile.id)
    return [LabelResponse.model_validate(label) for label in labels]


@router.post("", response_model=LabelResponse, status_code=status.HTTP_201_CREATED)
async def create_label(
    payload: CreateLabelRequest,
    profile: Annotated[Profile, Depends(get_current_profile)],
    service: Annotated[TaskService, Depends(get_task_service)],
) -> LabelResponse:
    label = await service.create_label(
        profile_id=profile.id,
        title=payload.title,
        color=payload.color,
        client_id=payload.id,
    )
    return LabelResponse.model_validate(label)


@router.patch("/{label_id}", response_model=LabelResponse)
async def update_label(
    label_id: UUID,
    payload: UpdateLabelRequest,
    profile: Annotated[Profile, Depends(get_current_profile)],
    service: Annotated[TaskService, Depends(get_task_service)],
) -> LabelResponse:
    try:
        label = await service.update_label(
            profile_id=profile.id,
            label_id=label_id,
            fields=set(payload.model_fields_set),
            title=payload.title,
            color=payload.color,
        )
    except TaskDomainError as error:
        raise label_error_to_http_exception(error) from error
    return LabelResponse.model_validate(label)


@router.delete("/{label_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_label(
    label_id: UUID,
    profile: Annotated[Profile, Depends(get_current_profile)],
    service: Annotated[TaskService, Depends(get_task_service)],
) -> None:
    try:
        await service.delete_label(profile_id=profile.id, label_id=label_id)
    except TaskDomainError as error:
        raise label_error_to_http_exception(error) from error
