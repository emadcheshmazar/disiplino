"""Persistence models owned by the Task module."""

from datetime import date, datetime, time
from uuid import UUID, uuid4

from app.core.database import Base
from app.modules.tasks.domain import (
    RecurrenceSchedule,
    TaskDayStatus,
    TaskKind,
    TaskOccurrenceType,
    TaskPriority,
    TaskStatus,
)
from sqlalchemy import (
    JSON,
    Column,
    Date,
    DateTime,
    Enum,
    ForeignKey,
    Integer,
    String,
    Table,
    UniqueConstraint,
    Uuid,
    func,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

task_labels = Table(
    "task_labels",
    Base.metadata,
    Column(
        "task_id",
        Uuid(as_uuid=True),
        ForeignKey("tasks.id", ondelete="CASCADE"),
        primary_key=True,
    ),
    Column(
        "label_id",
        Uuid(as_uuid=True),
        ForeignKey("labels.id", ondelete="CASCADE"),
        primary_key=True,
    ),
)


class Task(Base):
    __tablename__ = "tasks"

    id: Mapped[UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid4)
    profile_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("profiles.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    kind: Mapped[TaskKind] = mapped_column(
        Enum(TaskKind, native_enum=False, length=24), nullable=False, default=TaskKind.ONE_OFF
    )
    title: Mapped[str] = mapped_column(String(160), nullable=False)
    description: Mapped[str | None] = mapped_column(String(2_000), nullable=True)
    priority: Mapped[TaskPriority] = mapped_column(
        Enum(TaskPriority, native_enum=False, length=16),
        nullable=False,
        default=TaskPriority.NORMAL,
    )
    status: Mapped[TaskStatus] = mapped_column(
        Enum(TaskStatus, native_enum=False, length=32), nullable=False, default=TaskStatus.INBOX
    )
    status_before_deletion: Mapped[TaskStatus | None] = mapped_column(
        Enum(TaskStatus, native_enum=False, length=32), nullable=True
    )
    recurrence_schedule: Mapped[RecurrenceSchedule | None] = mapped_column(
        Enum(RecurrenceSchedule, native_enum=False, length=16), nullable=True
    )
    recurrence_weekdays: Mapped[list[int] | None] = mapped_column(JSON, nullable=True)
    recurrence_start: Mapped[date | None] = mapped_column(Date, nullable=True)
    recurrence_end: Mapped[date | None] = mapped_column(Date, nullable=True)
    due_time: Mapped[time | None] = mapped_column(nullable=True)
    image_storage_key: Mapped[str | None] = mapped_column(String(160), nullable=True)
    image_content_type: Mapped[str | None] = mapped_column(String(32), nullable=True)
    archived_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True, index=True
    )
    deleted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now(), onupdate=func.now()
    )
    subtasks: Mapped[list["Subtask"]] = relationship(
        back_populates="task", cascade="all, delete-orphan", order_by="Subtask.position"
    )
    labels: Mapped[list["Label"]] = relationship(
        secondary=task_labels, back_populates="tasks", order_by="Label.title"
    )

    @property
    def has_image(self) -> bool:
        return self.image_storage_key is not None


class TaskDayRecord(Base):
    __tablename__ = "task_day_records"
    __table_args__ = (UniqueConstraint("task_id", "day", name="uq_task_day_records_task_day"),)

    id: Mapped[UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid4)
    task_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("tasks.id", ondelete="CASCADE"), nullable=False, index=True
    )
    profile_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("profiles.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    day: Mapped[date] = mapped_column(Date, nullable=False, index=True)
    status: Mapped[TaskDayStatus] = mapped_column(
        Enum(TaskDayStatus, native_enum=False, length=32),
        nullable=False,
        default=TaskDayStatus.OPEN,
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
    closed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class TaskOccurrence(Base):
    """An immutable-day task instance, separate from its task template.

    A carry-over is deliberately a new occurrence.  This lets a missed recurring
    task remain reviewable while the same template can still create today's
    scheduled occurrence.
    """

    __tablename__ = "task_occurrences"
    __table_args__ = (
        UniqueConstraint(
            "task_id", "day", "occurrence_type", name="uq_task_occurrences_task_day_type"
        ),
    )

    id: Mapped[UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid4)
    task_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("tasks.id", ondelete="CASCADE"), nullable=False, index=True
    )
    profile_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("profiles.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    day: Mapped[date] = mapped_column(Date, nullable=False, index=True)
    occurrence_type: Mapped[TaskOccurrenceType] = mapped_column(
        Enum(TaskOccurrenceType, native_enum=False, length=16),
        nullable=False,
        default=TaskOccurrenceType.SCHEDULED,
    )
    source_occurrence_id: Mapped[UUID | None] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("task_occurrences.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    status: Mapped[TaskDayStatus] = mapped_column(
        Enum(TaskDayStatus, native_enum=False, length=32),
        nullable=False,
        default=TaskDayStatus.OPEN,
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
    closed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class Subtask(Base):
    __tablename__ = "subtasks"
    __table_args__ = (UniqueConstraint("task_id", "position", name="uq_subtasks_task_position"),)

    id: Mapped[UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid4)
    task_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("tasks.id", ondelete="CASCADE"), nullable=False, index=True
    )
    title: Mapped[str] = mapped_column(String(160), nullable=False)
    position: Mapped[int] = mapped_column(Integer, nullable=False)
    completed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    deleted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
    task: Mapped[Task] = relationship(back_populates="subtasks")


class Label(Base):
    __tablename__ = "labels"
    __table_args__ = (UniqueConstraint("profile_id", "title", name="uq_labels_profile_title"),)

    id: Mapped[UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid4)
    profile_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("profiles.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    title: Mapped[str] = mapped_column(String(48), nullable=False)
    color: Mapped[str] = mapped_column(String(7), nullable=False)
    deleted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now(), onupdate=func.now()
    )
    tasks: Mapped[list[Task]] = relationship(secondary=task_labels, back_populates="labels")
