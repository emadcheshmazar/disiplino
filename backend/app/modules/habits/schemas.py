"""HTTP DTOs for Habit management and today occurrences."""

from datetime import date, datetime
from decimal import Decimal
from typing import Annotated
from uuid import UUID

from app.modules.habits.domain import HabitSchedule
from app.modules.notifications.schemas import ReminderRuleResponse, ReminderSettingsPayload
from pydantic import BaseModel, ConfigDict, Field, StringConstraints, model_validator

HabitTitle = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=120)]
HabitUnit = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=24)]


class CreateHabitRequest(BaseModel):
    id: UUID | None = None
    title: HabitTitle
    schedule: HabitSchedule = HabitSchedule.DAILY
    weekdays: list[int] = Field(default_factory=list)
    minimum_value: Decimal | None = Field(default=None, ge=0)
    unit: HabitUnit | None = None
    #: Left out means "use the profile's habit defaults".
    reminders: ReminderSettingsPayload | None = None

    @model_validator(mode="after")
    def validate_measurement(self) -> "CreateHabitRequest":
        if self.minimum_value is None and self.unit is not None:
            raise ValueError("A unit requires a minimum value.")
        return self


class UpdateHabitRequest(BaseModel):
    title: HabitTitle | None = None
    schedule: HabitSchedule | None = None
    weekdays: list[int] | None = None
    minimum_value: Decimal | None = Field(default=None, ge=0)
    unit: HabitUnit | None = None
    reminders: ReminderSettingsPayload | None = None

    @model_validator(mode="after")
    def validate_update(self) -> "UpdateHabitRequest":
        if not self.model_fields_set:
            raise ValueError("At least one habit field is required.")
        return self


class HabitLogRequest(BaseModel):
    day: date
    is_completed: bool = True
    value: Decimal | None = Field(default=None, ge=0)


class HabitResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    title: str
    schedule: HabitSchedule
    weekdays: list[int]
    minimum_value: Decimal | None
    unit: str | None
    is_active: bool
    created_at: datetime
    reminders: list[ReminderRuleResponse] = Field(default_factory=list)


class HabitTodayResponse(HabitResponse):
    day: date
    is_completed: bool
    value: Decimal | None
    streak: int


class HabitHeatmapDay(BaseModel):
    day: date
    is_scheduled: bool
    is_completed: bool


class HabitHeatmapResponse(BaseModel):
    habit: HabitResponse
    days: list[HabitHeatmapDay]
