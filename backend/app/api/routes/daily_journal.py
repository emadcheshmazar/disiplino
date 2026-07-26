"""Profile-scoped Daily Journal API."""

from datetime import date
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.responses import FileResponse

from app.api.dependencies.daily_journal import get_daily_journal_service
from app.api.dependencies.identity import get_current_profile
from app.modules.daily_journal.schemas import (
    CreateDailyPhotoRequest,
    DailyEntryResponse,
    DailyPhotoResponse,
    UpdateDailyEntryRequest,
)
from app.modules.daily_journal.service import (
    DailyJournalError,
    DailyJournalService,
    DailyPhotoNotFoundError,
)
from app.modules.identity.models import Profile

router = APIRouter()


def journal_error_to_http_exception(error: DailyJournalError) -> HTTPException:
    if isinstance(error, DailyPhotoNotFoundError):
        return HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Journal photo was not found."
        )
    return HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=str(error))


def entry_response(
    day: date, note: str | None, photos: list[DailyPhotoResponse]
) -> DailyEntryResponse:
    return DailyEntryResponse(day=day, note=note, photos=photos)


@router.get("/{day}", response_model=DailyEntryResponse)
async def get_daily_entry(
    day: date,
    profile: Annotated[Profile, Depends(get_current_profile)],
    service: Annotated[DailyJournalService, Depends(get_daily_journal_service)],
) -> DailyEntryResponse:
    entry, photos = await service.get_entry(profile_id=profile.id, day=day)
    return entry_response(
        day,
        entry.note if entry is not None else None,
        [DailyPhotoResponse.model_validate(photo) for photo in photos],
    )


@router.patch("/{day}", response_model=DailyEntryResponse)
async def update_daily_entry(
    day: date,
    payload: UpdateDailyEntryRequest,
    profile: Annotated[Profile, Depends(get_current_profile)],
    service: Annotated[DailyJournalService, Depends(get_daily_journal_service)],
) -> DailyEntryResponse:
    entry, photos = await service.update_note(profile_id=profile.id, day=day, note=payload.note)
    return entry_response(
        day, entry.note, [DailyPhotoResponse.model_validate(photo) for photo in photos]
    )


@router.post(
    "/{day}/photos", response_model=DailyPhotoResponse, status_code=status.HTTP_201_CREATED
)
async def add_daily_photo(
    day: date,
    payload: CreateDailyPhotoRequest,
    profile: Annotated[Profile, Depends(get_current_profile)],
    service: Annotated[DailyJournalService, Depends(get_daily_journal_service)],
) -> DailyPhotoResponse:
    try:
        _, photo = await service.add_photo(
            profile_id=profile.id,
            day=day,
            data_url=payload.data_url,
            client_id=payload.id,
        )
    except DailyJournalError as error:
        raise journal_error_to_http_exception(error) from error
    return DailyPhotoResponse.model_validate(photo)


@router.get("/photos/{photo_id}/file")
async def get_daily_photo_file(
    photo_id: UUID,
    profile: Annotated[Profile, Depends(get_current_profile)],
    service: Annotated[DailyJournalService, Depends(get_daily_journal_service)],
) -> FileResponse:
    try:
        photo, path = await service.get_photo_file(profile_id=profile.id, photo_id=photo_id)
    except DailyJournalError as error:
        raise journal_error_to_http_exception(error) from error
    return FileResponse(path, media_type=photo.content_type)


@router.delete("/photos/{photo_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_daily_photo(
    photo_id: UUID,
    profile: Annotated[Profile, Depends(get_current_profile)],
    service: Annotated[DailyJournalService, Depends(get_daily_journal_service)],
) -> None:
    try:
        await service.delete_photo(profile_id=profile.id, photo_id=photo_id)
    except DailyJournalError as error:
        raise journal_error_to_http_exception(error) from error
