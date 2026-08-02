"""Schemas for public feature-request submissions."""

import re

from pydantic import BaseModel, Field, field_validator

_EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


class FeatureRequestCreate(BaseModel):
    message: str = Field(min_length=8, max_length=2000)
    name: str | None = Field(default=None, max_length=80)
    email: str | None = Field(default=None, max_length=320)

    @field_validator("name", "email")
    @classmethod
    def strip_optional(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip()
        return cleaned or None

    @field_validator("message")
    @classmethod
    def clean_message(cls, value: str) -> str:
        cleaned = value.strip()
        if len(cleaned) < 8:
            raise ValueError("Message is too short.")
        return cleaned

    @field_validator("email")
    @classmethod
    def validate_email(cls, value: str | None) -> str | None:
        if value is None:
            return None
        if not _EMAIL_RE.match(value):
            raise ValueError("Invalid email address.")
        return value


class FeatureRequestResponse(BaseModel):
    id: str
    status: str = "received"
