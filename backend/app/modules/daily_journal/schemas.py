"""HTTP DTOs for a single day's note and photos."""

from datetime import date, datetime
from typing import Annotated
from uuid import UUID

from pydantic import BaseModel, ConfigDict, StringConstraints

DailyNote = Annotated[str, StringConstraints(strip_whitespace=True, max_length=4_000)]
DataUrl = Annotated[str, StringConstraints(min_length=32, max_length=7_000_000)]


class UpdateDailyEntryRequest(BaseModel):
    note: DailyNote | None = None


class CreateDailyPhotoRequest(BaseModel):
    id: UUID | None = None
    data_url: DataUrl


class DailyPhotoResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    content_type: str
    created_at: datetime


class DailyEntryResponse(BaseModel):
    day: date
    note: str | None
    photos: list[DailyPhotoResponse]
