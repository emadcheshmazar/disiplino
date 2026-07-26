"""Read-only DTOs for monthly Calendar History."""

from datetime import date, datetime
from decimal import Decimal
from uuid import UUID

from app.modules.tasks.domain import TaskDayStatus, TaskPriority
from pydantic import BaseModel


class CalendarGoalResponse(BaseModel):
    id: UUID
    title: str
    has_image: bool
    is_completed: bool
    updated_at: datetime


class CalendarDaySummary(BaseModel):
    day: date
    task_count: int
    completed_task_count: int
    scheduled_habit_count: int
    completed_habit_count: int
    has_journal: bool
    #: The day's own cover photo, shown when no goal claims the cell.
    journal_photo_id: UUID | None = None
    has_goal_due: bool
    goals: list[CalendarGoalResponse]


class CalendarMonthResponse(BaseModel):
    month: date
    days: list[CalendarDaySummary]


class TaskHistoryResponse(BaseModel):
    id: UUID
    title: str
    priority: TaskPriority
    status: TaskDayStatus
    #: Derived from the recurrence rule rather than recorded, so nothing happened yet.
    is_planned: bool = False


class HabitHistoryResponse(BaseModel):
    id: UUID
    title: str
    is_completed: bool
    value: Decimal | None
    unit: str | None


class JournalHistoryResponse(BaseModel):
    note: str | None
    photo_ids: list[UUID]


class CalendarDayDetailResponse(BaseModel):
    day: date
    tasks: list[TaskHistoryResponse]
    habits: list[HabitHistoryResponse]
    goals: list[CalendarGoalResponse]
    journal: JournalHistoryResponse | None
