"""HTTP DTOs for the one-off Task vertical slice."""

from datetime import date, datetime, time
from typing import Annotated, Literal
from uuid import UUID

from app.modules.notifications.schemas import ReminderRuleResponse, ReminderSettingsPayload
from app.modules.tasks.domain import (
    RecurrenceSchedule,
    TaskDayStatus,
    TaskKind,
    TaskPriority,
    TaskResolution,
    TaskStatus,
)
from app.modules.tasks.models import Task, TaskOccurrence
from pydantic import BaseModel, ConfigDict, Field, StringConstraints, model_validator

TaskTitle = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=160)]
TaskDescription = Annotated[str, StringConstraints(strip_whitespace=True, max_length=2_000)]
LabelTitle = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=48)]
HexColor = Annotated[str, StringConstraints(pattern=r"^#[0-9A-Fa-f]{6}$")]


class NestedSubtaskRequest(BaseModel):
    id: UUID | None = None
    title: TaskTitle


class CreateTaskRequest(BaseModel):
    id: UUID | None = None
    title: TaskTitle
    placement: Literal["today", "inbox"] = "today"
    day: date | None = None
    priority: TaskPriority = TaskPriority.NORMAL
    description: TaskDescription | None = None
    label_ids: list[UUID] = Field(default_factory=list)
    #: Plain titles or `{id, title}` so clients can keep stable subtask UUIDs.
    subtasks: list[TaskTitle | NestedSubtaskRequest] = Field(default_factory=list)
    #: Stable id for the initial today occurrence (local-first / migrate).
    occurrence_id: UUID | None = None
    recurrence_schedule: RecurrenceSchedule | None = None
    recurrence_weekdays: list[int] = Field(default_factory=list)
    due_time: time | None = None
    #: Left out means "use the profile's task defaults", which is how a default is
    #: copied onto a new item instead of being referenced by it.
    reminders: ReminderSettingsPayload | None = None

    @model_validator(mode="after")
    def validate_placement_day(self) -> "CreateTaskRequest":
        if self.placement == "today" and self.day is None:
            raise ValueError("A day is required when creating a task for today.")
        if self.placement == "inbox" and self.day is not None:
            raise ValueError("An inbox task cannot have a day.")
        if self.recurrence_schedule is not None and self.placement != "today":
            raise ValueError("A recurring task must start today.")
        if self.recurrence_schedule == RecurrenceSchedule.WEEKLY and not self.recurrence_weekdays:
            raise ValueError("A weekly recurring task needs at least one weekday.")
        if self.recurrence_schedule == RecurrenceSchedule.DAILY and self.recurrence_weekdays:
            raise ValueError("A daily recurring task cannot have selected weekdays.")
        if self.recurrence_schedule is not None and self.subtasks:
            raise ValueError("Recurring tasks cannot have shared subtasks.")
        if self.occurrence_id is not None and self.placement != "today":
            raise ValueError("occurrence_id is only valid for today placement.")
        return self

    def normalized_subtasks(self) -> list[tuple[UUID | None, str]]:
        rows: list[tuple[UUID | None, str]] = []
        for item in self.subtasks:
            if isinstance(item, NestedSubtaskRequest):
                rows.append((item.id, item.title))
            else:
                rows.append((None, item))
        return rows


class TaskDayRequest(BaseModel):
    day: date
    occurrence_id: UUID | None = None


class PostponeTaskRequest(BaseModel):
    """Move an open occurrence from one day to another (e.g. today → tomorrow)."""

    from_day: date
    to_day: date
    occurrence_id: UUID | None = None

    @model_validator(mode="after")
    def validate_days(self) -> "PostponeTaskRequest":
        if self.to_day <= self.from_day:
            raise ValueError("to_day must be after from_day.")
        return self


class ResolveTaskRequest(BaseModel):
    resolution: TaskResolution
    occurrence_id: UUID | None = None


class TaskImageRequest(BaseModel):
    data_url: str = Field(min_length=1)


class RolloverRequest(BaseModel):
    today: date


class RolloverResponse(BaseModel):
    reviewed_task_count: int


class LabelResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    title: str
    color: str


class CreateLabelRequest(BaseModel):
    id: UUID | None = None
    title: LabelTitle
    color: HexColor


class UpdateLabelRequest(BaseModel):
    title: LabelTitle | None = None
    color: HexColor | None = None

    @model_validator(mode="after")
    def validate_at_least_one_field(self) -> "UpdateLabelRequest":
        if not self.model_fields_set:
            raise ValueError("At least one label field is required.")
        return self


class SubtaskResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    title: str
    position: int
    completed_at: datetime | None


class CreateSubtaskRequest(BaseModel):
    id: UUID | None = None
    title: TaskTitle


class UpdateSubtaskRequest(BaseModel):
    title: TaskTitle | None = None
    is_completed: bool | None = None

    @model_validator(mode="after")
    def validate_at_least_one_field(self) -> "UpdateSubtaskRequest":
        if not self.model_fields_set:
            raise ValueError("At least one subtask field is required.")
        return self


class UpdateTaskRequest(BaseModel):
    title: TaskTitle | None = None
    description: TaskDescription | None = None
    priority: TaskPriority | None = None
    label_ids: list[UUID] | None = None
    recurrence_schedule: RecurrenceSchedule | None = None
    recurrence_weekdays: list[int] | None = None
    due_time: time | None = None
    reminders: ReminderSettingsPayload | None = None

    @model_validator(mode="after")
    def validate_at_least_one_field(self) -> "UpdateTaskRequest":
        if not self.model_fields_set:
            raise ValueError("At least one task field is required.")
        return self


class DeleteTaskResponse(BaseModel):
    undo_expires_at: datetime


class TaskResponse(BaseModel):
    id: UUID
    title: str
    description: str | None
    kind: TaskKind
    priority: TaskPriority
    status: TaskStatus
    recurrence_schedule: RecurrenceSchedule | None
    recurrence_weekdays: list[int]
    due_time: time | None
    occurrence_id: UUID | None = None
    occurrence_day: date | None = None
    occurrence_status: TaskDayStatus | None = None
    occurrence_type: str | None = None
    #: When the day was closed, so a client can read the order tasks were ticked in.
    occurrence_closed_at: datetime | None = None
    has_image: bool = False
    archived_at: datetime | None = None
    created_at: datetime
    updated_at: datetime
    labels: list[LabelResponse]
    subtasks: list[SubtaskResponse]
    subtask_completed_count: int
    subtask_total_count: int
    subtask_progress_percent: int
    #: Silenced rules are included, so the form can show a reminder the user
    #: switched off from a notification as something they can switch back on.
    reminders: list[ReminderRuleResponse] = Field(default_factory=list)

    @classmethod
    def from_task(
        cls,
        task: Task,
        occurrence: TaskOccurrence | None = None,
        reminders: list[ReminderRuleResponse] | None = None,
    ) -> "TaskResponse":
        active_subtasks = [subtask for subtask in task.subtasks if subtask.deleted_at is None]
        active_labels = [label for label in task.labels if label.deleted_at is None]
        completed_count = sum(subtask.completed_at is not None for subtask in active_subtasks)
        total_count = len(active_subtasks)
        return cls(
            id=task.id,
            title=task.title,
            description=task.description,
            kind=task.kind,
            priority=task.priority,
            status=task.status,
            recurrence_schedule=task.recurrence_schedule,
            recurrence_weekdays=task.recurrence_weekdays or [],
            due_time=task.due_time,
            occurrence_id=occurrence.id if occurrence else None,
            occurrence_day=occurrence.day if occurrence else None,
            occurrence_status=occurrence.status if occurrence else None,
            occurrence_type=occurrence.occurrence_type.value if occurrence else None,
            occurrence_closed_at=occurrence.closed_at if occurrence else None,
            has_image=task.has_image,
            archived_at=task.archived_at,
            created_at=task.created_at,
            updated_at=task.updated_at,
            labels=[LabelResponse.model_validate(label) for label in active_labels],
            subtasks=[SubtaskResponse.model_validate(subtask) for subtask in active_subtasks],
            subtask_completed_count=completed_count,
            subtask_total_count=total_count,
            subtask_progress_percent=round((completed_count / total_count) * 100)
            if total_count
            else 0,
            reminders=reminders or [],
        )
