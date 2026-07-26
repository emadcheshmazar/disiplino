"""Persistence boundary for Task use cases."""

from datetime import date
from typing import Protocol, cast
from uuid import UUID

from app.modules.tasks.domain import (
    TaskDayStatus,
    TaskKind,
    TaskOccurrenceType,
    TaskPriority,
    TaskStatus,
)
from app.modules.tasks.models import Label, Subtask, Task, TaskDayRecord, TaskOccurrence
from sqlalchemy import Select, case, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload


class TaskRepository(Protocol):
    async def create_task(self, task: Task) -> Task: ...

    async def create_day_record(self, record: TaskDayRecord) -> TaskDayRecord: ...

    async def create_occurrence(self, occurrence: TaskOccurrence) -> TaskOccurrence: ...

    async def get_task(self, *, profile_id: UUID, task_id: UUID) -> Task | None: ...

    async def get_task_including_deleted(
        self, *, profile_id: UUID, task_id: UUID
    ) -> Task | None: ...

    async def get_deleted_task(self, *, profile_id: UUID, task_id: UUID) -> Task | None: ...

    async def get_day_record(self, *, task_id: UUID, day: date) -> TaskDayRecord | None: ...

    async def get_occurrence(
        self, *, task_id: UUID, day: date, occurrence_type: TaskOccurrenceType
    ) -> TaskOccurrence | None: ...

    async def get_occurrence_by_id(
        self, *, profile_id: UUID, occurrence_id: UUID
    ) -> TaskOccurrence | None: ...

    async def list_occurrences_for_task(self, *, task_id: UUID) -> list[TaskOccurrence]: ...

    async def get_review_record(self, *, task_id: UUID) -> TaskDayRecord | None: ...

    async def get_open_record(self, *, task_id: UUID) -> TaskDayRecord | None: ...

    async def get_latest_completed_record(self, *, task_id: UUID) -> TaskDayRecord | None: ...

    async def get_latest_not_needed_record(self, *, task_id: UUID) -> TaskDayRecord | None: ...

    async def list_inbox(self, *, profile_id: UUID) -> list[Task]: ...

    async def list_archived(self, *, profile_id: UUID) -> list[Task]: ...

    async def list_today(self, *, profile_id: UUID, day: date) -> list[Task]: ...

    async def list_today_occurrences(
        self, *, profile_id: UUID, day: date
    ) -> list[tuple[Task, TaskOccurrence]]: ...

    async def list_review_pending(self, *, profile_id: UUID) -> list[Task]: ...

    async def list_review_occurrences(
        self, *, profile_id: UUID
    ) -> list[tuple[Task, TaskOccurrence]]: ...

    async def list_recurring_for_day(self, *, profile_id: UUID, day: date) -> list[Task]: ...

    async def list_open_records_before(
        self, *, profile_id: UUID, before_day: date
    ) -> list[tuple[Task, TaskDayRecord]]: ...

    async def list_open_occurrences_before(
        self, *, profile_id: UUID, before_day: date
    ) -> list[tuple[Task, TaskOccurrence]]: ...

    async def list_labels(self, *, profile_id: UUID) -> list[Label]: ...

    async def get_labels(self, *, profile_id: UUID, label_ids: list[UUID]) -> list[Label]: ...

    async def get_label(
        self, *, profile_id: UUID, label_id: UUID, include_deleted: bool = False
    ) -> Label | None: ...

    async def create_label(self, label: Label) -> Label: ...

    async def create_subtask(self, subtask: Subtask) -> Subtask: ...

    async def get_subtask(self, *, task_id: UUID, subtask_id: UUID) -> Subtask | None: ...

    async def flush(self) -> None: ...

    async def refresh_task(self, task: Task) -> None: ...


class SQLAlchemyTaskRepository:
    def __init__(self, session: AsyncSession) -> None:
        self._session = session

    async def create_task(self, task: Task) -> Task:
        self._session.add(task)
        await self._session.flush()
        await self._session.refresh(task)
        return task

    async def create_day_record(self, record: TaskDayRecord) -> TaskDayRecord:
        self._session.add(record)
        await self._session.flush()
        await self._session.refresh(record)
        return record

    async def create_occurrence(self, occurrence: TaskOccurrence) -> TaskOccurrence:
        self._session.add(occurrence)
        await self._session.flush()
        await self._session.refresh(occurrence)
        return occurrence

    async def get_task(self, *, profile_id: UUID, task_id: UUID) -> Task | None:
        statement = self._task_statement().where(
            Task.id == task_id,
            Task.profile_id == profile_id,
            Task.status != TaskStatus.DELETED,
        )
        return cast(Task | None, await self._session.scalar(statement))

    async def get_task_including_deleted(
        self, *, profile_id: UUID, task_id: UUID
    ) -> Task | None:
        statement = self._task_statement().where(
            Task.id == task_id,
            Task.profile_id == profile_id,
        )
        return cast(Task | None, await self._session.scalar(statement))

    async def get_deleted_task(self, *, profile_id: UUID, task_id: UUID) -> Task | None:
        statement = self._task_statement().where(
            Task.id == task_id,
            Task.profile_id == profile_id,
            Task.status == TaskStatus.DELETED,
        )
        return cast(Task | None, await self._session.scalar(statement))

    async def get_day_record(self, *, task_id: UUID, day: date) -> TaskDayRecord | None:
        statement = select(TaskDayRecord).where(
            TaskDayRecord.task_id == task_id,
            TaskDayRecord.day == day,
        )
        return cast(TaskDayRecord | None, await self._session.scalar(statement))

    async def get_occurrence(
        self, *, task_id: UUID, day: date, occurrence_type: TaskOccurrenceType
    ) -> TaskOccurrence | None:
        statement = select(TaskOccurrence).where(
            TaskOccurrence.task_id == task_id,
            TaskOccurrence.day == day,
            TaskOccurrence.occurrence_type == occurrence_type,
        )
        return cast(TaskOccurrence | None, await self._session.scalar(statement))

    async def get_occurrence_by_id(
        self, *, profile_id: UUID, occurrence_id: UUID
    ) -> TaskOccurrence | None:
        statement = select(TaskOccurrence).where(
            TaskOccurrence.id == occurrence_id, TaskOccurrence.profile_id == profile_id
        )
        return cast(TaskOccurrence | None, await self._session.scalar(statement))

    async def list_occurrences_for_task(self, *, task_id: UUID) -> list[TaskOccurrence]:
        statement = select(TaskOccurrence).where(TaskOccurrence.task_id == task_id).order_by(
            TaskOccurrence.day.desc(), TaskOccurrence.created_at.desc()
        )
        return list((await self._session.scalars(statement)).all())

    async def get_review_record(self, *, task_id: UUID) -> TaskDayRecord | None:
        statement = select(TaskDayRecord).where(
            TaskDayRecord.task_id == task_id,
            TaskDayRecord.status == TaskDayStatus.CLOSED_PENDING_REVIEW,
        )
        return cast(TaskDayRecord | None, await self._session.scalar(statement))

    async def get_open_record(self, *, task_id: UUID) -> TaskDayRecord | None:
        statement = select(TaskDayRecord).where(
            TaskDayRecord.task_id == task_id,
            TaskDayRecord.status == TaskDayStatus.OPEN,
        )
        return cast(TaskDayRecord | None, await self._session.scalar(statement))

    async def get_latest_completed_record(self, *, task_id: UUID) -> TaskDayRecord | None:
        statement = (
            select(TaskDayRecord)
            .where(
                TaskDayRecord.task_id == task_id, TaskDayRecord.status == TaskDayStatus.COMPLETED
            )
            .order_by(TaskDayRecord.day.desc())
        )
        return cast(TaskDayRecord | None, await self._session.scalar(statement))

    async def get_latest_not_needed_record(self, *, task_id: UUID) -> TaskDayRecord | None:
        statement = (
            select(TaskDayRecord)
            .where(
                TaskDayRecord.task_id == task_id, TaskDayRecord.status == TaskDayStatus.NOT_NEEDED
            )
            .order_by(TaskDayRecord.day.desc())
        )
        return cast(TaskDayRecord | None, await self._session.scalar(statement))

    async def list_inbox(self, *, profile_id: UUID) -> list[Task]:
        statement = (
            self._task_statement()
            .where(
                Task.profile_id == profile_id,
                Task.status == TaskStatus.INBOX,
                Task.archived_at.is_(None),
            )
            .order_by(Task.created_at.desc())
        )
        return list((await self._session.scalars(statement)).all())

    async def list_archived(self, *, profile_id: UUID) -> list[Task]:
        statement = (
            self._task_statement()
            .where(
                Task.profile_id == profile_id,
                Task.status != TaskStatus.DELETED,
                Task.archived_at.is_not(None),
            )
            .order_by(Task.archived_at.desc())
        )
        return list((await self._session.scalars(statement)).all())

    async def list_today(self, *, profile_id: UUID, day: date) -> list[Task]:
        priority_order = case(
            (Task.priority == TaskPriority.FROG, 0),
            (Task.priority == TaskPriority.IMPORTANT, 1),
            else_=2,
        )
        statement = (
            self._task_statement()
            .join(TaskDayRecord, TaskDayRecord.task_id == Task.id)
            .where(
                Task.profile_id == profile_id,
                Task.status.in_([TaskStatus.TODAY_OPEN, TaskStatus.COMPLETED]),
                TaskDayRecord.day == day,
                TaskDayRecord.status.in_([TaskDayStatus.OPEN, TaskDayStatus.COMPLETED]),
            )
            .order_by(priority_order, Task.created_at.asc())
        )
        return list((await self._session.scalars(statement)).all())

    async def list_today_occurrences(
        self, *, profile_id: UUID, day: date
    ) -> list[tuple[Task, TaskOccurrence]]:
        priority_order = case(
            (Task.priority == TaskPriority.FROG, 0),
            (Task.priority == TaskPriority.IMPORTANT, 1),
            else_=2,
        )
        statement = (
            select(Task, TaskOccurrence)
            .join(TaskOccurrence, TaskOccurrence.task_id == Task.id)
            .options(selectinload(Task.subtasks), selectinload(Task.labels))
            .where(
                Task.profile_id == profile_id,
                Task.status != TaskStatus.DELETED,
                Task.archived_at.is_(None),
                TaskOccurrence.day == day,
                TaskOccurrence.status.in_([TaskDayStatus.OPEN, TaskDayStatus.COMPLETED]),
            )
            .order_by(priority_order, Task.created_at.asc(), TaskOccurrence.created_at.asc())
        )
        result = await self._session.execute(statement)
        return list(cast(list[tuple[Task, TaskOccurrence]], result.tuples().all()))

    async def list_review_pending(self, *, profile_id: UUID) -> list[Task]:
        statement = (
            self._task_statement()
            .where(Task.profile_id == profile_id, Task.status == TaskStatus.REVIEW_PENDING)
            .order_by(Task.updated_at.asc())
        )
        return list((await self._session.scalars(statement)).all())

    async def list_review_occurrences(
        self, *, profile_id: UUID
    ) -> list[tuple[Task, TaskOccurrence]]:
        statement = (
            select(Task, TaskOccurrence)
            .join(TaskOccurrence, TaskOccurrence.task_id == Task.id)
            .options(selectinload(Task.subtasks), selectinload(Task.labels))
            .where(
                Task.profile_id == profile_id,
                Task.status != TaskStatus.DELETED,
                Task.archived_at.is_(None),
                TaskOccurrence.status == TaskDayStatus.CLOSED_PENDING_REVIEW,
            )
            .order_by(TaskOccurrence.day.asc(), TaskOccurrence.created_at.asc())
        )
        result = await self._session.execute(statement)
        return list(cast(list[tuple[Task, TaskOccurrence]], result.tuples().all()))

    async def list_recurring_for_day(self, *, profile_id: UUID, day: date) -> list[Task]:
        statement = self._task_statement().where(
            Task.profile_id == profile_id,
            Task.kind == TaskKind.RECURRING,
            Task.status != TaskStatus.DELETED,
            Task.archived_at.is_(None),
            Task.recurrence_start <= day,
            (Task.recurrence_end.is_(None)) | (Task.recurrence_end >= day),
        )
        return list((await self._session.scalars(statement)).all())

    async def list_open_records_before(
        self, *, profile_id: UUID, before_day: date
    ) -> list[tuple[Task, TaskDayRecord]]:
        statement = (
            select(Task, TaskDayRecord)
            .join(TaskDayRecord, TaskDayRecord.task_id == Task.id)
            .where(
                Task.profile_id == profile_id,
                Task.kind == TaskKind.ONE_OFF,
                Task.status == TaskStatus.TODAY_OPEN,
                TaskDayRecord.status == TaskDayStatus.OPEN,
                TaskDayRecord.day < before_day,
            )
        )
        result = await self._session.execute(statement)
        return list(cast(list[tuple[Task, TaskDayRecord]], result.tuples().all()))

    async def list_open_occurrences_before(
        self, *, profile_id: UUID, before_day: date
    ) -> list[tuple[Task, TaskOccurrence]]:
        statement = (
            select(Task, TaskOccurrence)
            .join(TaskOccurrence, TaskOccurrence.task_id == Task.id)
            .where(
                Task.profile_id == profile_id,
                Task.status != TaskStatus.DELETED,
                Task.archived_at.is_(None),
                TaskOccurrence.status == TaskDayStatus.OPEN,
                TaskOccurrence.day < before_day,
            )
        )
        result = await self._session.execute(statement)
        return list(cast(list[tuple[Task, TaskOccurrence]], result.tuples().all()))

    async def list_labels(self, *, profile_id: UUID) -> list[Label]:
        statement = (
            select(Label)
            .where(Label.profile_id == profile_id, Label.deleted_at.is_(None))
            .order_by(Label.title.asc())
        )
        return list((await self._session.scalars(statement)).all())

    async def get_labels(self, *, profile_id: UUID, label_ids: list[UUID]) -> list[Label]:
        if not label_ids:
            return []
        statement = select(Label).where(
            Label.profile_id == profile_id,
            Label.id.in_(label_ids),
            Label.deleted_at.is_(None),
        )
        return list((await self._session.scalars(statement)).all())

    async def get_label(
        self, *, profile_id: UUID, label_id: UUID, include_deleted: bool = False
    ) -> Label | None:
        statement = select(Label).where(Label.profile_id == profile_id, Label.id == label_id)
        if not include_deleted:
            statement = statement.where(Label.deleted_at.is_(None))
        return cast(Label | None, await self._session.scalar(statement))

    async def create_label(self, label: Label) -> Label:
        self._session.add(label)
        await self._session.flush()
        await self._session.refresh(label)
        return label

    async def create_subtask(self, subtask: Subtask) -> Subtask:
        self._session.add(subtask)
        await self._session.flush()
        await self._session.refresh(subtask)
        return subtask

    async def get_subtask(self, *, task_id: UUID, subtask_id: UUID) -> Subtask | None:
        statement = select(Subtask).where(Subtask.task_id == task_id, Subtask.id == subtask_id)
        return cast(Subtask | None, await self._session.scalar(statement))

    async def flush(self) -> None:
        await self._session.flush()

    async def refresh_task(self, task: Task) -> None:
        await self._session.refresh(task)

    @staticmethod
    def _task_statement() -> Select[tuple[Task]]:
        return select(Task).options(selectinload(Task.subtasks), selectinload(Task.labels))
