from datetime import date, datetime
from uuid import UUID

from app.modules.goals.models import GoalLinkType, GoalStatus
from app.modules.notifications.schemas import ReminderRuleResponse, ReminderSettingsPayload
from pydantic import BaseModel, ConfigDict, Field


class GoalRequest(BaseModel):
    id: UUID | None = None
    title: str = Field(min_length=1, max_length=160)
    target_date: date
    show_on_today: bool = True
    actions: list["GoalActionRequest"] = Field(default_factory=list)
    #: Left out means "use the profile's goal defaults" when creating, and "leave
    #: the reminders alone" when editing.
    reminders: ReminderSettingsPayload | None = None


class GoalImageRequest(BaseModel):
    data_url: str = Field(min_length=1)


class GoalActionRequest(BaseModel):
    item_type: GoalLinkType
    item_id: UUID


class GoalActionResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: UUID
    item_type: GoalLinkType
    item_id: UUID


class GoalResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: UUID
    title: str
    target_date: date
    status: GoalStatus
    show_on_today: bool
    has_image: bool
    actions: list[GoalActionResponse]
    completed_at: datetime | None
    updated_at: datetime
    reminders: list[ReminderRuleResponse] = Field(default_factory=list)
