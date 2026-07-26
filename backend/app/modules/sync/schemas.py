"""HTTP DTOs for the full-profile sync snapshot."""

from datetime import date, datetime, time
from decimal import Decimal
from uuid import UUID

from app.modules.goals.models import GoalLinkType, GoalStatus
from app.modules.habits.domain import HabitSchedule
from app.modules.notifications.domain import ReminderItemType
from app.modules.tasks.domain import (
    RecurrenceSchedule,
    TaskDayStatus,
    TaskKind,
    TaskOccurrenceType,
    TaskPriority,
    TaskStatus,
)
from pydantic import BaseModel, ConfigDict, Field


class SyncProfile(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    display_name: str
    created_at: datetime
    updated_at: datetime


class SyncTask(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    kind: TaskKind
    title: str
    description: str | None
    priority: TaskPriority
    status: TaskStatus
    recurrence_schedule: RecurrenceSchedule | None
    recurrence_weekdays: list[int] | None
    recurrence_start: date | None
    recurrence_end: date | None
    due_time: time | None
    image_storage_key: str | None
    image_content_type: str | None
    archived_at: datetime | None
    deleted_at: datetime | None
    created_at: datetime
    updated_at: datetime


class SyncTaskOccurrence(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    task_id: UUID
    day: date
    occurrence_type: TaskOccurrenceType
    source_occurrence_id: UUID | None
    status: TaskDayStatus
    created_at: datetime
    closed_at: datetime | None


class SyncSubtask(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    task_id: UUID
    title: str
    position: int
    completed_at: datetime | None
    deleted_at: datetime | None
    created_at: datetime


class SyncLabel(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    title: str
    color: str
    deleted_at: datetime | None
    created_at: datetime
    updated_at: datetime


class SyncTaskLabel(BaseModel):
    task_id: UUID
    label_id: UUID


class SyncHabit(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    title: str
    schedule: HabitSchedule
    weekdays: list[int]
    minimum_value: Decimal | None
    unit: str | None
    is_active: bool
    created_at: datetime
    updated_at: datetime


class SyncHabitLog(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    habit_id: UUID
    day: date
    is_completed: bool
    value: Decimal | None
    deleted_at: datetime | None
    recorded_at: datetime


class SyncGoalAction(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    goal_id: UUID
    item_type: GoalLinkType
    item_id: UUID
    deleted_at: datetime | None
    created_at: datetime


class SyncGoal(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    title: str
    target_date: date
    status: GoalStatus
    show_on_today: bool
    image_storage_key: str | None
    image_content_type: str | None
    completed_at: datetime | None
    created_at: datetime
    updated_at: datetime
    actions: list[SyncGoalAction] = Field(default_factory=list)


class SyncDailyPhoto(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    entry_id: UUID
    storage_key: str
    content_type: str
    created_at: datetime


class SyncDailyEntry(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    day: date
    note: str | None
    created_at: datetime
    updated_at: datetime
    photos: list[SyncDailyPhoto] = Field(default_factory=list)


class SyncNotificationSettings(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    timezone: str
    day_end_time: time
    push_enabled: bool
    default_task_offsets: list[int]
    default_habit_offsets: list[int]
    default_goal_offsets: list[int]
    locale: str
    created_at: datetime
    updated_at: datetime


class SyncReminderRule(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    item_type: ReminderItemType
    task_id: UUID | None
    habit_id: UUID | None
    goal_id: UUID | None
    offset_minutes: int
    is_enabled: bool
    created_at: datetime
    updated_at: datetime


class SyncSnapshotResponse(BaseModel):
    profile: SyncProfile
    tasks: list[SyncTask]
    task_occurrences: list[SyncTaskOccurrence]
    subtasks: list[SyncSubtask]
    labels: list[SyncLabel]
    task_labels: list[SyncTaskLabel]
    habits: list[SyncHabit]
    habit_logs: list[SyncHabitLog]
    goals: list[SyncGoal]
    daily_entries: list[SyncDailyEntry]
    notification_settings: SyncNotificationSettings | None
    reminder_rules: list[SyncReminderRule]
