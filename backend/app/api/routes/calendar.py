"""Read-only Calendar History API."""

from datetime import date
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, status

from app.api.dependencies.calendar import get_calendar_history_service
from app.api.dependencies.identity import get_current_profile
from app.modules.calendar.schemas import CalendarDayDetailResponse, CalendarMonthResponse
from app.modules.calendar.service import CalendarHistoryService
from app.modules.identity.models import Profile

router = APIRouter()


@router.get("/month", response_model=CalendarMonthResponse)
async def get_calendar_month(
    month: date,
    profile: Annotated[Profile, Depends(get_current_profile)],
    service: Annotated[CalendarHistoryService, Depends(get_calendar_history_service)],
) -> CalendarMonthResponse:
    return await service.month(profile_id=profile.id, month=month)


@router.get("/range", response_model=CalendarMonthResponse)
async def get_calendar_range(
    start: date,
    end: date,
    profile: Annotated[Profile, Depends(get_current_profile)],
    service: Annotated[CalendarHistoryService, Depends(get_calendar_history_service)],
) -> CalendarMonthResponse:
    if end < start:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="The range end must not be before its start.",
        )
    if (end - start).days > 62:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="The range must not be longer than 62 days.",
        )
    return await service.range(profile_id=profile.id, start=start, end=end)


@router.get("/days/{day}", response_model=CalendarDayDetailResponse)
async def get_calendar_day(
    day: date,
    profile: Annotated[Profile, Depends(get_current_profile)],
    service: Annotated[CalendarHistoryService, Depends(get_calendar_history_service)],
) -> CalendarDayDetailResponse:
    return await service.day_detail(profile_id=profile.id, day=day)
