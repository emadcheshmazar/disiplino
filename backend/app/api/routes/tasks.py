"""Action-based Task API for Inbox and Today."""

from collections.abc import Sequence
from datetime import date, timedelta
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.responses import FileResponse

from app.api.dependencies.identity import get_current_profile
from app.api.dependencies.notifications import get_notification_service
from app.api.dependencies.tasks import get_task_image_service, get_task_service
from app.modules.identity.models import Profile
from app.modules.media.images import ImageValidationError
from app.modules.notifications.domain import NotificationDomainError, ReminderItemType
from app.modules.notifications.schemas import ReminderRuleResponse
from app.modules.notifications.service import NotificationService
from app.modules.tasks.domain import TaskDomainError, TaskImageNotFoundError, TaskNotFoundError
from app.modules.tasks.images import TaskImageService
from app.modules.tasks.models import Task, TaskOccurrence
from app.modules.tasks.schemas import (
    CreateSubtaskRequest,
    CreateTaskRequest,
    DeleteTaskResponse,
    PostponeTaskRequest,
    ResolveTaskRequest,
    RolloverRequest,
    RolloverResponse,
    TaskDayRequest,
    TaskImageRequest,
    TaskResponse,
    UpdateSubtaskRequest,
    UpdateTaskRequest,
)
from app.modules.tasks.service import TaskService

router = APIRouter()


def task_error_to_http_exception(error: TaskDomainError) -> HTTPException:
    if isinstance(error, TaskNotFoundError):
        return HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Task was not found.")
    if isinstance(error, TaskImageNotFoundError):
        return HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Task photo was not found."
        )
    return HTTPException(status_code=status.HTTP_409_CONFLICT, detail=str(error))


def reminder_error_to_http_exception(error: NotificationDomainError) -> HTTPException:
    return HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=str(error))


async def task_response(
    notifications: NotificationService,
    profile_id: UUID,
    task: Task,
    occurrence: TaskOccurrence | None = None,
) -> TaskResponse:
    """Serialize one task together with the reminders it currently carries.

    The two services meet here rather than inside `TaskService`, so the task
    module never learns that reminders exist.
    """
    rules = await notifications.list_item_rules(
        profile_id=profile_id, item_type=ReminderItemType.TASK, item_id=task.id
    )
    return TaskResponse.from_task(
        task, occurrence, reminders=ReminderRuleResponse.from_rules(rules)
    )


async def task_responses(
    notifications: NotificationService,
    profile_id: UUID,
    items: Sequence[tuple[Task, TaskOccurrence | None]],
) -> list[TaskResponse]:
    rules = await notifications.rules_by_item(
        profile_id=profile_id,
        item_type=ReminderItemType.TASK,
        item_ids=[task.id for task, _ in items],
    )
    return [
        TaskResponse.from_task(
            task, occurrence, reminders=ReminderRuleResponse.from_rules(rules[task.id])
        )
        for task, occurrence in items
    ]


@router.post("", response_model=TaskResponse, status_code=status.HTTP_201_CREATED)
async def create_task(
    payload: CreateTaskRequest,
    profile: Annotated[Profile, Depends(get_current_profile)],
    service: Annotated[TaskService, Depends(get_task_service)],
    notifications: Annotated[NotificationService, Depends(get_notification_service)],
) -> TaskResponse:
    task = await service.create(
        profile_id=profile.id,
        title=payload.title,
        priority=payload.priority,
        day=payload.day if payload.placement == "today" else None,
        description=payload.description,
        label_ids=payload.label_ids,
        subtasks=payload.normalized_subtasks(),
        occurrence_id=payload.occurrence_id,
        recurrence_schedule=payload.recurrence_schedule,
        recurrence_weekdays=payload.recurrence_weekdays,
        due_time=payload.due_time,
        client_id=payload.id,
    )
    try:
        rules = await notifications.sync_item_rules(
            profile_id=profile.id,
            item_type=ReminderItemType.TASK,
            item_id=task.id,
            payload=payload.reminders,
            use_defaults=True,
        )
    except NotificationDomainError as error:
        raise reminder_error_to_http_exception(error) from error
    return TaskResponse.from_task(task, reminders=ReminderRuleResponse.from_rules(rules))


@router.get("/inbox", response_model=list[TaskResponse])
async def list_inbox_tasks(
    profile: Annotated[Profile, Depends(get_current_profile)],
    service: Annotated[TaskService, Depends(get_task_service)],
    notifications: Annotated[NotificationService, Depends(get_notification_service)],
) -> list[TaskResponse]:
    tasks = await service.list_inbox(profile_id=profile.id)
    return await task_responses(notifications, profile.id, [(task, None) for task in tasks])


@router.get("/archived", response_model=list[TaskResponse])
async def list_archived_tasks(
    profile: Annotated[Profile, Depends(get_current_profile)],
    service: Annotated[TaskService, Depends(get_task_service)],
    notifications: Annotated[NotificationService, Depends(get_notification_service)],
) -> list[TaskResponse]:
    tasks = await service.list_archived(profile_id=profile.id)
    return await task_responses(notifications, profile.id, [(task, None) for task in tasks])


@router.get("/today", response_model=list[TaskResponse])
async def list_today_tasks(
    day: date,
    profile: Annotated[Profile, Depends(get_current_profile)],
    service: Annotated[TaskService, Depends(get_task_service)],
    notifications: Annotated[NotificationService, Depends(get_notification_service)],
) -> list[TaskResponse]:
    tasks = await service.list_today(profile_id=profile.id, day=day)
    return await task_responses(notifications, profile.id, list(tasks))


@router.get("/review", response_model=list[TaskResponse])
async def list_review_tasks(
    profile: Annotated[Profile, Depends(get_current_profile)],
    service: Annotated[TaskService, Depends(get_task_service)],
    notifications: Annotated[NotificationService, Depends(get_notification_service)],
) -> list[TaskResponse]:
    tasks = await service.list_review_pending(profile_id=profile.id)
    return await task_responses(notifications, profile.id, list(tasks))


@router.post("/rollover", response_model=RolloverResponse)
async def rollover_tasks(
    payload: RolloverRequest,
    profile: Annotated[Profile, Depends(get_current_profile)],
    service: Annotated[TaskService, Depends(get_task_service)],
) -> RolloverResponse:
    count = await service.rollover(profile_id=profile.id, today=payload.today)
    return RolloverResponse(reviewed_task_count=count)


@router.post("/{task_id}/plan-today", response_model=TaskResponse)
async def plan_task_today(
    task_id: UUID,
    payload: TaskDayRequest,
    profile: Annotated[Profile, Depends(get_current_profile)],
    service: Annotated[TaskService, Depends(get_task_service)],
    notifications: Annotated[NotificationService, Depends(get_notification_service)],
) -> TaskResponse:
    try:
        task = await service.plan_today(
            profile_id=profile.id,
            task_id=task_id,
            day=payload.day,
            occurrence_id=payload.occurrence_id,
        )
    except TaskDomainError as error:
        raise task_error_to_http_exception(error) from error
    return await task_response(notifications, profile.id, task)


@router.post("/{task_id}/postpone", response_model=TaskResponse)
async def postpone_task(
    task_id: UUID,
    payload: PostponeTaskRequest,
    profile: Annotated[Profile, Depends(get_current_profile)],
    service: Annotated[TaskService, Depends(get_task_service)],
    notifications: Annotated[NotificationService, Depends(get_notification_service)],
) -> TaskResponse:
    try:
        task = await service.postpone(
            profile_id=profile.id,
            task_id=task_id,
            from_day=payload.from_day,
            to_day=payload.to_day,
            occurrence_id=payload.occurrence_id,
        )
    except TaskDomainError as error:
        raise task_error_to_http_exception(error) from error
    return await task_response(notifications, profile.id, task)


@router.post("/{task_id}/complete", response_model=TaskResponse)
async def complete_task(
    task_id: UUID,
    payload: TaskDayRequest,
    profile: Annotated[Profile, Depends(get_current_profile)],
    service: Annotated[TaskService, Depends(get_task_service)],
    notifications: Annotated[NotificationService, Depends(get_notification_service)],
) -> TaskResponse:
    try:
        task = await service.complete(
            profile_id=profile.id,
            task_id=task_id,
            day=payload.day,
            occurrence_id=payload.occurrence_id,
        )
    except TaskDomainError as error:
        raise task_error_to_http_exception(error) from error
    return await task_response(notifications, profile.id, task)


@router.post("/{task_id}/uncomplete", response_model=TaskResponse)
async def uncomplete_task(
    task_id: UUID,
    payload: TaskDayRequest,
    profile: Annotated[Profile, Depends(get_current_profile)],
    service: Annotated[TaskService, Depends(get_task_service)],
    notifications: Annotated[NotificationService, Depends(get_notification_service)],
) -> TaskResponse:
    try:
        task = await service.uncomplete(
            profile_id=profile.id,
            task_id=task_id,
            day=payload.day,
            occurrence_id=payload.occurrence_id,
        )
    except TaskDomainError as error:
        raise task_error_to_http_exception(error) from error
    return await task_response(notifications, profile.id, task)


@router.post("/{task_id}/archive", response_model=TaskResponse)
async def archive_task(
    task_id: UUID,
    profile: Annotated[Profile, Depends(get_current_profile)],
    service: Annotated[TaskService, Depends(get_task_service)],
    notifications: Annotated[NotificationService, Depends(get_notification_service)],
) -> TaskResponse:
    try:
        task = await service.archive(profile_id=profile.id, task_id=task_id)
    except TaskDomainError as error:
        raise task_error_to_http_exception(error) from error
    return await task_response(notifications, profile.id, task)


@router.post("/{task_id}/unarchive", response_model=TaskResponse)
async def unarchive_task(
    task_id: UUID,
    profile: Annotated[Profile, Depends(get_current_profile)],
    service: Annotated[TaskService, Depends(get_task_service)],
    notifications: Annotated[NotificationService, Depends(get_notification_service)],
) -> TaskResponse:
    try:
        task = await service.unarchive(profile_id=profile.id, task_id=task_id)
    except TaskDomainError as error:
        raise task_error_to_http_exception(error) from error
    return await task_response(notifications, profile.id, task)


@router.post("/{task_id}/resolve", response_model=TaskResponse)
async def resolve_task_review(
    task_id: UUID,
    payload: ResolveTaskRequest,
    profile: Annotated[Profile, Depends(get_current_profile)],
    service: Annotated[TaskService, Depends(get_task_service)],
    notifications: Annotated[NotificationService, Depends(get_notification_service)],
) -> TaskResponse:
    try:
        task = await service.resolve_review(
            profile_id=profile.id,
            task_id=task_id,
            resolution=payload.resolution,
            occurrence_id=payload.occurrence_id,
        )
    except TaskDomainError as error:
        raise task_error_to_http_exception(error) from error
    return await task_response(notifications, profile.id, task)


@router.patch("/{task_id}", response_model=TaskResponse)
async def update_task(
    task_id: UUID,
    payload: UpdateTaskRequest,
    profile: Annotated[Profile, Depends(get_current_profile)],
    service: Annotated[TaskService, Depends(get_task_service)],
    notifications: Annotated[NotificationService, Depends(get_notification_service)],
) -> TaskResponse:
    try:
        task = await service.update_task(
            profile_id=profile.id,
            task_id=task_id,
            fields=set(payload.model_fields_set),
            title=payload.title,
            description=payload.description,
            priority=payload.priority,
            label_ids=payload.label_ids,
            recurrence_schedule=payload.recurrence_schedule,
            recurrence_weekdays=payload.recurrence_weekdays,
            due_time=payload.due_time,
        )
    except TaskDomainError as error:
        raise task_error_to_http_exception(error) from error
    try:
        rules = await notifications.sync_item_rules(
            profile_id=profile.id,
            item_type=ReminderItemType.TASK,
            item_id=task.id,
            payload=payload.reminders if "reminders" in payload.model_fields_set else None,
        )
    except NotificationDomainError as error:
        raise reminder_error_to_http_exception(error) from error
    return TaskResponse.from_task(task, reminders=ReminderRuleResponse.from_rules(rules))


@router.post(
    "/{task_id}/subtasks", response_model=TaskResponse, status_code=status.HTTP_201_CREATED
)
async def create_subtask(
    task_id: UUID,
    payload: CreateSubtaskRequest,
    profile: Annotated[Profile, Depends(get_current_profile)],
    service: Annotated[TaskService, Depends(get_task_service)],
    notifications: Annotated[NotificationService, Depends(get_notification_service)],
) -> TaskResponse:
    try:
        task = await service.create_subtask(
            profile_id=profile.id,
            task_id=task_id,
            title=payload.title,
            client_id=payload.id,
        )
    except TaskDomainError as error:
        raise task_error_to_http_exception(error) from error
    return await task_response(notifications, profile.id, task)


@router.patch("/{task_id}/subtasks/{subtask_id}", response_model=TaskResponse)
async def update_subtask(
    task_id: UUID,
    subtask_id: UUID,
    payload: UpdateSubtaskRequest,
    profile: Annotated[Profile, Depends(get_current_profile)],
    service: Annotated[TaskService, Depends(get_task_service)],
    notifications: Annotated[NotificationService, Depends(get_notification_service)],
) -> TaskResponse:
    try:
        task = await service.update_subtask(
            profile_id=profile.id,
            task_id=task_id,
            subtask_id=subtask_id,
            fields=set(payload.model_fields_set),
            title=payload.title,
            is_completed=payload.is_completed,
        )
    except TaskDomainError as error:
        raise task_error_to_http_exception(error) from error
    return await task_response(notifications, profile.id, task)


@router.delete("/{task_id}/subtasks/{subtask_id}", response_model=TaskResponse)
async def delete_subtask(
    task_id: UUID,
    subtask_id: UUID,
    profile: Annotated[Profile, Depends(get_current_profile)],
    service: Annotated[TaskService, Depends(get_task_service)],
    notifications: Annotated[NotificationService, Depends(get_notification_service)],
) -> TaskResponse:
    try:
        task = await service.delete_subtask(
            profile_id=profile.id, task_id=task_id, subtask_id=subtask_id
        )
    except TaskDomainError as error:
        raise task_error_to_http_exception(error) from error
    return await task_response(notifications, profile.id, task)


@router.put("/{task_id}/image", response_model=TaskResponse)
async def set_task_image(
    task_id: UUID,
    payload: TaskImageRequest,
    profile: Annotated[Profile, Depends(get_current_profile)],
    service: Annotated[TaskImageService, Depends(get_task_image_service)],
    notifications: Annotated[NotificationService, Depends(get_notification_service)],
) -> TaskResponse:
    try:
        task = await service.set(profile_id=profile.id, task_id=task_id, data_url=payload.data_url)
    except ImageValidationError as error:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=str(error)
        ) from error
    except TaskDomainError as error:
        raise task_error_to_http_exception(error) from error
    return await task_response(notifications, profile.id, task)


@router.get("/{task_id}/image")
async def get_task_image(
    task_id: UUID,
    profile: Annotated[Profile, Depends(get_current_profile)],
    service: Annotated[TaskImageService, Depends(get_task_image_service)],
) -> FileResponse:
    try:
        content_type, path = await service.get_file(profile_id=profile.id, task_id=task_id)
    except TaskDomainError as error:
        raise task_error_to_http_exception(error) from error
    return FileResponse(path, media_type=content_type)


@router.delete("/{task_id}/image", response_model=TaskResponse)
async def delete_task_image(
    task_id: UUID,
    profile: Annotated[Profile, Depends(get_current_profile)],
    service: Annotated[TaskImageService, Depends(get_task_image_service)],
    notifications: Annotated[NotificationService, Depends(get_notification_service)],
) -> TaskResponse:
    try:
        task = await service.delete(profile_id=profile.id, task_id=task_id)
    except TaskDomainError as error:
        raise task_error_to_http_exception(error) from error
    return await task_response(notifications, profile.id, task)


@router.delete("/{task_id}", response_model=DeleteTaskResponse)
async def delete_task(
    task_id: UUID,
    profile: Annotated[Profile, Depends(get_current_profile)],
    service: Annotated[TaskService, Depends(get_task_service)],
) -> DeleteTaskResponse:
    try:
        deleted_at = await service.delete(profile_id=profile.id, task_id=task_id)
    except TaskDomainError as error:
        raise task_error_to_http_exception(error) from error
    return DeleteTaskResponse(undo_expires_at=deleted_at + timedelta(seconds=5))


@router.post("/{task_id}/undo-delete", response_model=TaskResponse)
async def undo_task_delete(
    task_id: UUID,
    profile: Annotated[Profile, Depends(get_current_profile)],
    service: Annotated[TaskService, Depends(get_task_service)],
    notifications: Annotated[NotificationService, Depends(get_notification_service)],
) -> TaskResponse:
    try:
        task = await service.undo_delete(profile_id=profile.id, task_id=task_id)
    except TaskDomainError as error:
        raise task_error_to_http_exception(error) from error
    return await task_response(notifications, profile.id, task)
