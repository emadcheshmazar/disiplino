"""Profile-scoped API for Habits and their daily occurrences."""

from datetime import date
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, status

from app.api.dependencies.habits import get_habit_service
from app.api.dependencies.identity import get_current_profile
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

router = APIRouter()


def habit_error_to_http_exception(error: HabitDomainError) -> HTTPException:
    if isinstance(error, HabitNotFoundError):
        return HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Habit was not found.")
    return HTTPException(status_code=status.HTTP_409_CONFLICT, detail=str(error))


def today_response(
    habit: Habit, log: HabitLog | None, day: date, streak: int
) -> HabitTodayResponse:
    return HabitTodayResponse(
        **HabitResponse.model_validate(habit).model_dump(),
        day=day,
        is_completed=log.is_completed if log is not None else False,
        value=log.value if log is not None else None,
        streak=streak,
    )


@router.get("/today", response_model=list[HabitTodayResponse])
async def list_today_habits(
    day: date,
    profile: Annotated[Profile, Depends(get_current_profile)],
    service: Annotated[HabitService, Depends(get_habit_service)],
) -> list[HabitTodayResponse]:
    occurrences = await service.list_today(profile_id=profile.id, day=day)
    return [today_response(habit, log, day, streak) for habit, log, streak in occurrences]


@router.get("", response_model=list[HabitResponse])
async def list_active_habits(
    profile: Annotated[Profile, Depends(get_current_profile)],
    service: Annotated[HabitService, Depends(get_habit_service)],
) -> list[HabitResponse]:
    habits = await service.list_active(profile_id=profile.id)
    return [HabitResponse.model_validate(habit) for habit in habits]


@router.get("/{habit_id}/heatmap", response_model=HabitHeatmapResponse)
async def get_habit_heatmap(
    habit_id: UUID,
    until: date,
    profile: Annotated[Profile, Depends(get_current_profile)],
    service: Annotated[HabitService, Depends(get_habit_service)],
    days: Annotated[int, Query(ge=7, le=84)] = 28,
) -> HabitHeatmapResponse:
    try:
        habit, history = await service.heatmap(
            profile_id=profile.id, habit_id=habit_id, until_day=until, days=days
        )
    except HabitDomainError as error:
        raise habit_error_to_http_exception(error) from error
    return HabitHeatmapResponse(
        habit=HabitResponse.model_validate(habit),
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
) -> HabitResponse:
    try:
        habit = await service.create(profile_id=profile.id, **payload.model_dump())
    except HabitDomainError as error:
        raise habit_error_to_http_exception(error) from error
    return HabitResponse.model_validate(habit)


@router.patch("/{habit_id}", response_model=HabitResponse)
async def update_habit(
    habit_id: UUID,
    payload: UpdateHabitRequest,
    profile: Annotated[Profile, Depends(get_current_profile)],
    service: Annotated[HabitService, Depends(get_habit_service)],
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
    return HabitResponse.model_validate(habit)


@router.post("/{habit_id}/log", response_model=HabitTodayResponse)
async def record_habit(
    habit_id: UUID,
    payload: HabitLogRequest,
    profile: Annotated[Profile, Depends(get_current_profile)],
    service: Annotated[HabitService, Depends(get_habit_service)],
) -> HabitTodayResponse:
    try:
        habit, log, streak = await service.record(
            profile_id=profile.id, habit_id=habit_id, **payload.model_dump()
        )
    except HabitDomainError as error:
        raise habit_error_to_http_exception(error) from error
    return today_response(habit, log, payload.day, streak)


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
