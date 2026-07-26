"""Profile-scoped API for Habits and their daily occurrences."""

from collections.abc import Sequence
from datetime import date
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, status

from app.api.dependencies.habits import get_habit_service
from app.api.dependencies.identity import get_current_profile
from app.api.dependencies.notifications import get_notification_service
from app.modules.habits.domain import HabitDomainError, HabitNotFoundError
from app.modules.habits.models import Habit, HabitLog
from app.modules.habits.schemas import (
    CreateHabitRequest,
    HabitHeatmapDay,
    HabitHeatmapResponse,
    HabitLogRequest,
    HabitResponse,
    HabitTodayResponse,
    UpdateHabitRequest,
)
from app.modules.habits.service import HabitService
from app.modules.identity.models import Profile
from app.modules.notifications.domain import NotificationDomainError, ReminderItemType
from app.modules.notifications.models import ReminderRule
from app.modules.notifications.schemas import ReminderRuleResponse
from app.modules.notifications.service import NotificationService

router = APIRouter()


def habit_error_to_http_exception(error: HabitDomainError) -> HTTPException:
    if isinstance(error, HabitNotFoundError):
        return HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Habit was not found.")
    return HTTPException(status_code=status.HTTP_409_CONFLICT, detail=str(error))


def reminder_error_to_http_exception(error: NotificationDomainError) -> HTTPException:
    return HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=str(error))


def habit_response(habit: Habit, rules: Sequence[ReminderRule]) -> HabitResponse:
    return HabitResponse.model_validate(habit).model_copy(
        update={"reminders": ReminderRuleResponse.from_rules(rules)}
    )


def today_response(
    habit: Habit, log: HabitLog | None, day: date, streak: int, rules: Sequence[ReminderRule]
) -> HabitTodayResponse:
    return HabitTodayResponse(
        **habit_response(habit, rules).model_dump(),
        day=day,
        is_completed=log.is_completed if log is not None else False,
        value=log.value if log is not None else None,
        streak=streak,
    )


async def habit_rules(
    notifications: NotificationService, profile_id: UUID, habit_id: UUID
) -> list[ReminderRule]:
    """The reminders of one habit, read where the two services meet: the route."""
    return await notifications.list_item_rules(
        profile_id=profile_id, item_type=ReminderItemType.HABIT, item_id=habit_id
    )


@router.get("/today", response_model=list[HabitTodayResponse])
async def list_today_habits(
    day: date,
    profile: Annotated[Profile, Depends(get_current_profile)],
    service: Annotated[HabitService, Depends(get_habit_service)],
    notifications: Annotated[NotificationService, Depends(get_notification_service)],
) -> list[HabitTodayResponse]:
    occurrences = await service.list_today(profile_id=profile.id, day=day)
    rules = await notifications.rules_by_item(
        profile_id=profile.id,
        item_type=ReminderItemType.HABIT,
        item_ids=[habit.id for habit, _, _ in occurrences],
    )
    return [
        today_response(habit, log, day, streak, rules[habit.id])
        for habit, log, streak in occurrences
    ]


@router.get("", response_model=list[HabitResponse])
async def list_active_habits(
    profile: Annotated[Profile, Depends(get_current_profile)],
    service: Annotated[HabitService, Depends(get_habit_service)],
    notifications: Annotated[NotificationService, Depends(get_notification_service)],
) -> list[HabitResponse]:
    habits = await service.list_active(profile_id=profile.id)
    rules = await notifications.rules_by_item(
        profile_id=profile.id,
        item_type=ReminderItemType.HABIT,
        item_ids=[habit.id for habit in habits],
    )
    return [habit_response(habit, rules[habit.id]) for habit in habits]


@router.get("/{habit_id}/heatmap", response_model=HabitHeatmapResponse)
async def get_habit_heatmap(
    habit_id: UUID,
    until: date,
    profile: Annotated[Profile, Depends(get_current_profile)],
    service: Annotated[HabitService, Depends(get_habit_service)],
    notifications: Annotated[NotificationService, Depends(get_notification_service)],
    days: Annotated[int, Query(ge=7, le=84)] = 28,
) -> HabitHeatmapResponse:
    try:
        habit, history = await service.heatmap(
            profile_id=profile.id, habit_id=habit_id, until_day=until, days=days
        )
    except HabitDomainError as error:
        raise habit_error_to_http_exception(error) from error
    return HabitHeatmapResponse(
        habit=habit_response(habit, await habit_rules(notifications, profile.id, habit.id)),
        days=[
            HabitHeatmapDay(day=day, is_scheduled=scheduled, is_completed=completed)
            for day, scheduled, completed in history
        ],
    )


@router.post("", response_model=HabitResponse, status_code=status.HTTP_201_CREATED)
async def create_habit(
    payload: CreateHabitRequest,
    profile: Annotated[Profile, Depends(get_current_profile)],
    service: Annotated[HabitService, Depends(get_habit_service)],
    notifications: Annotated[NotificationService, Depends(get_notification_service)],
) -> HabitResponse:
    try:
        habit = await service.create(
            profile_id=profile.id,
            **payload.model_dump(exclude={"reminders", "id"}),
            client_id=payload.id,
        )
    except HabitDomainError as error:
        raise habit_error_to_http_exception(error) from error
    try:
        rules = await notifications.sync_item_rules(
            profile_id=profile.id,
            item_type=ReminderItemType.HABIT,
            item_id=habit.id,
            payload=payload.reminders,
            use_defaults=True,
        )
    except NotificationDomainError as error:
        raise reminder_error_to_http_exception(error) from error
    return habit_response(habit, rules)


@router.patch("/{habit_id}", response_model=HabitResponse)
async def update_habit(
    habit_id: UUID,
    payload: UpdateHabitRequest,
    profile: Annotated[Profile, Depends(get_current_profile)],
    service: Annotated[HabitService, Depends(get_habit_service)],
    notifications: Annotated[NotificationService, Depends(get_notification_service)],
) -> HabitResponse:
    try:
        habit = await service.update(
            profile_id=profile.id,
            habit_id=habit_id,
            fields=set(payload.model_fields_set),
            title=payload.title,
            schedule=payload.schedule,
            weekdays=payload.weekdays,
            minimum_value=payload.minimum_value,
            unit=payload.unit,
        )
    except HabitDomainError as error:
        raise habit_error_to_http_exception(error) from error
    try:
        rules = await notifications.sync_item_rules(
            profile_id=profile.id,
            item_type=ReminderItemType.HABIT,
            item_id=habit.id,
            payload=payload.reminders if "reminders" in payload.model_fields_set else None,
        )
    except NotificationDomainError as error:
        raise reminder_error_to_http_exception(error) from error
    return habit_response(habit, rules)


@router.post("/{habit_id}/log", response_model=HabitTodayResponse)
async def record_habit(
    habit_id: UUID,
    payload: HabitLogRequest,
    profile: Annotated[Profile, Depends(get_current_profile)],
    service: Annotated[HabitService, Depends(get_habit_service)],
    notifications: Annotated[NotificationService, Depends(get_notification_service)],
) -> HabitTodayResponse:
    try:
        habit, log, streak = await service.record(
            profile_id=profile.id, habit_id=habit_id, **payload.model_dump()
        )
    except HabitDomainError as error:
        raise habit_error_to_http_exception(error) from error
    rules = await habit_rules(notifications, profile.id, habit.id)
    return today_response(habit, log, payload.day, streak, rules)


@router.delete("/{habit_id}", status_code=status.HTTP_204_NO_CONTENT)
async def archive_habit(
    habit_id: UUID,
    profile: Annotated[Profile, Depends(get_current_profile)],
    service: Annotated[HabitService, Depends(get_habit_service)],
) -> None:
    try:
        await service.archive(profile_id=profile.id, habit_id=habit_id)
    except HabitDomainError as error:
        raise habit_error_to_http_exception(error) from error
