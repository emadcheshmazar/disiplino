"""HTTP DTOs for Profile and auth endpoints; ORM models never leave the API boundary."""

from datetime import datetime
from typing import Annotated
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, StringConstraints

DisplayName = Annotated[
    str,
    StringConstraints(strip_whitespace=True, min_length=1, max_length=60),
]
Password = Annotated[str, StringConstraints(min_length=8, max_length=128)]
Email = Annotated[
    str,
    StringConstraints(
        strip_whitespace=True,
        min_length=3,
        max_length=320,
        pattern=r"^[^@\s]+@[^@\s]+\.[^@\s]+$",
    ),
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


class RegisterRequest(BaseModel):
    email: Email
    password: Password
    display_name: DisplayName | None = None


class LoginRequest(BaseModel):
    email: Email
    password: Password


class RefreshRequest(BaseModel):
    refresh_token: str = Field(min_length=1)


class AuthTokensResponse(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str = "bearer"
    profile: ProfileResponse
    profile_token: str


class RefreshResponse(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str = "bearer"
    profile: ProfileResponse
