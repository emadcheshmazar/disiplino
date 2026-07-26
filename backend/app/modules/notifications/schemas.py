"""HTTP DTOs for reminders, notification settings and push subscriptions."""

from collections.abc import Iterable
from datetime import date, datetime, time
from typing import Annotated, Literal
from uuid import UUID

from app.modules.notifications.domain import (
    MAX_OFFSET_MINUTES,
    MAX_RULES_PER_ITEM,
    PushProvider,
    ReminderItemType,
    ScheduledReminderStatus,
)
from app.modules.notifications.models import ReminderRule
from pydantic import BaseModel, ConfigDict, Field, StringConstraints, model_validator

OffsetMinutes = Annotated[int, Field(ge=0, le=MAX_OFFSET_MINUTES)]
OffsetList = Annotated[list[OffsetMinutes], Field(max_length=MAX_RULES_PER_ITEM)]
TimezoneName = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=64)]
PushEndpoint = Annotated[
    str, StringConstraints(strip_whitespace=True, min_length=1, max_length=512)
]
PushKey = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=255)]
UserAgent = Annotated[str, StringConstraints(strip_whitespace=True, max_length=255)]


class ReminderSettingsPayload(BaseModel):
    """The reminder field of a Task, Habit or Goal form.

    Reminders have no form or endpoint of their own; they travel inside the item
    they belong to, so there is only ever one way to create or edit an item.
    """

    enabled: bool = True
    offsets_minutes: OffsetList = Field(default_factory=list)


class ReminderRuleResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    offset_minutes: int
    is_enabled: bool

    @classmethod
    def from_rules(cls, rules: Iterable[ReminderRule]) -> list["ReminderRuleResponse"]:
        return [cls.model_validate(rule) for rule in rules]


class NotificationSettingsResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    timezone: str
    day_end_time: time
    push_enabled: bool
    default_task_offsets: list[int]
    default_habit_offsets: list[int]
    default_goal_offsets: list[int]
    locale: str


class UpdateNotificationSettingsRequest(BaseModel):
    timezone: TimezoneName | None = None
    day_end_time: time | None = None
    push_enabled: bool | None = None
    default_task_offsets: OffsetList | None = None
    default_habit_offsets: OffsetList | None = None
    default_goal_offsets: OffsetList | None = None
    locale: Literal["fa", "en"] | None = None

    @model_validator(mode="after")
    def validate_at_least_one_field(self) -> "UpdateNotificationSettingsRequest":
        if not self.model_fields_set:
            raise ValueError("At least one notification setting is required.")
        return self


class PushSubscriptionRequest(BaseModel):
    provider: PushProvider = PushProvider.WEB_PUSH
    endpoint: PushEndpoint
    p256dh_key: PushKey | None = None
    auth_key: PushKey | None = None
    user_agent: UserAgent | None = None

    @model_validator(mode="after")
    def validate_web_push_keys(self) -> "PushSubscriptionRequest":
        if self.provider == PushProvider.WEB_PUSH and (
            self.p256dh_key is None or self.auth_key is None
        ):
            raise ValueError("A Web Push subscription needs both of its keys.")
        return self


class DeletePushSubscriptionRequest(BaseModel):
    provider: PushProvider = PushProvider.WEB_PUSH
    endpoint: PushEndpoint


class PushSubscriptionResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    provider: PushProvider
    endpoint: str
    user_agent: str | None
    created_at: datetime
    last_success_at: datetime | None


class TestNotificationResponse(BaseModel):
    """Whether the round trip to this profile's devices actually works."""

    devices: int
    delivered: int
    detail: str | None


class VapidPublicKeyResponse(BaseModel):
    #: Absent when the server has no VAPID key pair, which is the only honest way
    #: to tell a client that subscribing would fail before it asks for permission.
    public_key: str | None


class ScheduledReminderResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    rule_id: UUID
    target_day: date
    fire_at: datetime
    status: ScheduledReminderStatus
    acknowledged_at: datetime | None


class DueReminderResponse(BaseModel):
    """A reminder that was delivered and is still waiting for a decision."""

    scheduled_id: UUID
    rule_id: UUID
    item_type: ReminderItemType
    item_id: UUID
    title: str
    offset_minutes: int
    target_day: date
    fire_at: datetime
    due_at: datetime
