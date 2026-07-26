"""HTTP DTOs for Profile endpoints; ORM models never leave the API boundary."""

from datetime import datetime
from typing import Annotated
from uuid import UUID

from pydantic import BaseModel, ConfigDict, StringConstraints

DisplayName = Annotated[
    str,
    StringConstraints(strip_whitespace=True, min_length=1, max_length=60),
]


class BootstrapProfileRequest(BaseModel):
    display_name: DisplayName


class UpdateProfileRequest(BaseModel):
    display_name: DisplayName


class ProfileResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    display_name: str
    created_at: datetime
    updated_at: datetime


class BootstrapProfileResponse(BaseModel):
    profile: ProfileResponse
    token: str
