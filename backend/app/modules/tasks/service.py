"""Application use cases for the one-off Task lifecycle."""

from datetime import UTC, date, datetime, time, timedelta
from uuid import UUID

from app.modules.tasks.domain import (
    RecurrenceSchedule,
    TaskDayStatus,
    TaskKind,
    TaskNotFoundError,
    TaskOccurrenceType,
    TaskPriority,
    TaskResolution,
    TaskStatus,
    TaskTransitionError,
    is_scheduled_for_day,
)
from app.modules.tasks.models import Label, Subtask, Task, TaskOccurrence
from app.modules.tasks.repository import TaskRepository


class TaskService:
    def __init__(self, repository: TaskRepository) -> None:
        self._repository = repository

    async def create(
        self,
        *,
        profile_id: UUID,
        title: str,
        priority: TaskPriority,
        day: date | None,
        description: str | None = None,
        label_ids: list[UUID] | None = None,
        subtask_titles: list[str] | None = None,
        subtasks: list[tuple[UUID | None, str]] | None = None,
        occurrence_id: UUID | None = None,
        recurrence_schedule: RecurrenceSchedule | None = None,
        recurrence_weekdays: list[int] | None = None,
        due_time: time | None = None,
        client_id: UUID | None = None,
    ) -> Task:
        if client_id is not None:
            existing = await self._repository.get_task_including_deleted(
                profile_id=profile_id, task_id=client_id
            )
            if existing is not None:
                if existing.status == TaskStatus.DELETED:
                    raise TaskTransitionError("A deleted task already uses this id.")
                return existing
        labels = await self._get_labels(profile_id=profile_id, label_ids=label_ids or [])
        is_recurring = recurrence_schedule is not None
        if is_recurring and day is None:
            raise TaskTransitionError("A recurring task needs a start day.")
        weekdays = self._validate_recurrence(recurrence_schedule, recurrence_weekdays or [])
        status = TaskStatus.TODAY_OPEN if day is not None else TaskStatus.INBOX
        task = Task(
            **({"id": client_id} if client_id is not None else {}),
            profile_id=profile_id,
            kind=TaskKind.RECURRING if is_recurring else TaskKind.ONE_OFF,
            title=title,
            description=description,
            priority=priority,
            status=status,
            labels=labels,
            recurrence_schedule=recurrence_schedule,
            recurrence_weekdays=weekdays if is_recurring else None,
            recurrence_start=day if is_recurring else None,
            due_time=due_time,
        )
        task = await self._repository.create_task(task)
        if day is not None and (
            not is_recurring or is_scheduled_for_day(recurrence_schedule, weekdays, day)
        ):
            await self._repository.create_occurrence(
                TaskOccurrence(
                    **({"id": occurrence_id} if occurrence_id is not None else {}),
                    profile_id=profile_id,
                    task_id=task.id,
                    day=day,
                    occurrence_type=TaskOccurrenceType.SCHEDULED,
                    status=TaskDayStatus.OPEN,
                )
            )
        nested = subtasks
        if nested is None and subtask_titles is not None:
            nested = [(None, title) for title in subtask_titles]
        for position, (subtask_id, subtask_title) in enumerate(nested or []):
            await self._repository.create_subtask(
                Subtask(
                    **({"id": subtask_id} if subtask_id is not None else {}),
                    task_id=task.id,
                    title=subtask_title,
                    position=position,
                )
            )
        return await self._get_task(profile_id=profile_id, task_id=task.id)

    async def list_inbox(self, *, profile_id: UUID) -> list[Task]:
        return await self._repository.list_inbox(profile_id=profile_id)

    async def list_archived(self, *, profile_id: UUID) -> list[Task]:
        return await self._repository.list_archived(profile_id=profile_id)

    async def archive(self, *, profile_id: UUID, task_id: UUID) -> Task:
        """Park a task without losing it; open days are closed as no longer needed."""
        task = await self._get_task(profile_id=profile_id, task_id=task_id)
        if task.archived_at is not None:
            raise TaskTransitionError("Task is already archived.")
        now = datetime.now(UTC)
        for occurrence in await self._repository.list_occurrences_for_task(task_id=task.id):
            if occurrence.status == TaskDayStatus.OPEN:
                occurrence.status = TaskDayStatus.NOT_NEEDED
                occurrence.closed_at = now
        task.archived_at = now
        await self._repository.flush()
        return await self._get_task(profile_id=profile_id, task_id=task.id)

    async def unarchive(self, *, profile_id: UUID, task_id: UUID) -> Task:
        """Return a task to the backlog so the user decides its next day."""
        task = await self._get_task(profile_id=profile_id, task_id=task_id)
        if task.archived_at is None:
            raise TaskTransitionError("Task is not archived.")
        task.archived_at = None
        if task.kind == TaskKind.ONE_OFF:
            task.status = TaskStatus.INBOX
        await self._repository.flush()
        return await self._get_task(profile_id=profile_id, task_id=task.id)

    async def list_today(self, *, profile_id: UUID, day: date) -> list[tuple[Task, TaskOccurrence]]:
        await self._materialize_recurring(profile_id=profile_id, day=day)
        return await self._repository.list_today_occurrences(profile_id=profile_id, day=day)

    async def list_review_pending(self, *, profile_id: UUID) -> list[tuple[Task, TaskOccurrence]]:
        return await self._repository.list_review_occurrences(profile_id=profile_id)

    async def plan_today(
        self, *, profile_id: UUID, task_id: UUID, day: date, occurrence_id: UUID | None = None
    ) -> Task:
        task = await self._get_task(profile_id=profile_id, task_id=task_id)
        review_occurrences = [
            occurrence
            for candidate, occurrence in await self._repository.list_review_occurrences(
                profile_id=profile_id
            )
            if candidate.id == task.id
        ]
        if task.status != TaskStatus.INBOX and not review_occurrences:
            raise TaskTransitionError("Task cannot be planned for today from its current state.")

        if occurrence_id is not None:
            review_occurrences = [
                occurrence for occurrence in review_occurrences if occurrence.id == occurrence_id
            ]
            if not review_occurrences:
                raise TaskTransitionError("Task review occurrence was not found.")
        for review_occurrence in review_occurrences:
            review_occurrence.status = TaskDayStatus.NOT_COMPLETED
            review_occurrence.closed_at = datetime.now(UTC)

        occurrence_type = (
            TaskOccurrenceType.CARRY_OVER if review_occurrences else TaskOccurrenceType.SCHEDULED
        )
        existing_occurrence = await self._repository.get_occurrence(
            task_id=task.id, day=day, occurrence_type=occurrence_type
        )
        if existing_occurrence is not None:
            raise TaskTransitionError("Task already has this occurrence for the selected day.")
        source_occurrence_id = review_occurrences[0].id if review_occurrences else None
        if (
            task.status in {TaskStatus.INBOX, TaskStatus.REVIEW_PENDING}
            and task.kind == TaskKind.ONE_OFF
        ):
            task.status = TaskStatus.TODAY_OPEN
        await self._repository.create_occurrence(
            TaskOccurrence(
                profile_id=profile_id,
                task_id=task.id,
                day=day,
                occurrence_type=occurrence_type,
                source_occurrence_id=source_occurrence_id,
                status=TaskDayStatus.OPEN,
            )
        )
        await self._repository.flush()
        return await self._get_task(profile_id=profile_id, task_id=task.id)

    async def postpone(
        self,
        *,
        profile_id: UUID,
        task_id: UUID,
        from_day: date,
        to_day: date,
        occurrence_id: UUID | None = None,
    ) -> Task:
        """Move an open occurrence from from_day onto to_day (same task)."""
        if to_day <= from_day:
            raise TaskTransitionError("The target day must be after the current day.")
        task = await self._get_task(profile_id=profile_id, task_id=task_id)
        if task.archived_at is not None:
            raise TaskTransitionError("An archived task cannot be postponed.")
        if occurrence_id is None:
            occurrence = await self._find_open_occurrence(task_id=task.id, day=from_day)
        else:
            occurrence = await self._repository.get_occurrence_by_id(
                profile_id=profile_id, occurrence_id=occurrence_id
            )
            if (
                occurrence is None
                or occurrence.task_id != task.id
                or occurrence.day != from_day
                or occurrence.status != TaskDayStatus.OPEN
            ):
                raise TaskTransitionError("Open task occurrence was not found for the selected day.")
        if occurrence is None:
            raise TaskTransitionError("Open task occurrence was not found for the selected day.")

        for occurrence_type in (TaskOccurrenceType.CARRY_OVER, TaskOccurrenceType.SCHEDULED):
            existing_open = await self._repository.get_occurrence(
                task_id=task.id, day=to_day, occurrence_type=occurrence_type
            )
            if existing_open is not None and existing_open.status == TaskDayStatus.OPEN:
                raise TaskTransitionError("Task already has an open occurrence on the target day.")

        now = datetime.now(UTC)
        occurrence.status = TaskDayStatus.NOT_NEEDED
        occurrence.closed_at = now
        existing_carry = await self._repository.get_occurrence(
            task_id=task.id, day=to_day, occurrence_type=TaskOccurrenceType.CARRY_OVER
        )
        if existing_carry is not None:
            existing_carry.status = TaskDayStatus.OPEN
            existing_carry.closed_at = None
            existing_carry.source_occurrence_id = occurrence.id
        else:
            await self._repository.create_occurrence(
                TaskOccurrence(
                    profile_id=profile_id,
                    task_id=task.id,
                    day=to_day,
                    occurrence_type=TaskOccurrenceType.CARRY_OVER,
                    source_occurrence_id=occurrence.id,
                    status=TaskDayStatus.OPEN,
                )
            )
        if task.kind == TaskKind.ONE_OFF:
            task.status = TaskStatus.TODAY_OPEN
        await self._repository.flush()
        return await self._get_task(profile_id=profile_id, task_id=task.id)

    async def complete(
        self, *, profile_id: UUID, task_id: UUID, day: date, occurrence_id: UUID | None = None
    ) -> Task:
        task = await self._get_task(profile_id=profile_id, task_id=task_id)
        occurrence: TaskOccurrence | None
        if occurrence_id is None:
            occurrence = await self._find_open_occurrence(task_id=task.id, day=day)
        else:
            occurrence = await self._repository.get_occurrence_by_id(
                profile_id=profile_id, occurrence_id=occurrence_id
            )
            if occurrence is None or occurrence.task_id != task.id or occurrence.day != day:
                raise TaskTransitionError("Task occurrence was not found for the selected day.")
        if occurrence is None:
            raise TaskTransitionError("Task occurrence was not found for the selected day.")
        return await self._complete_task(task=task, occurrence=occurrence)

    async def uncomplete(
        self, *, profile_id: UUID, task_id: UUID, day: date, occurrence_id: UUID | None = None
    ) -> Task:
        """Reopen a completed occurrence so the day can be corrected."""
        task = await self._get_task(profile_id=profile_id, task_id=task_id)
        if occurrence_id is None:
            occurrence = await self._find_completed_occurrence(task_id=task.id, day=day)
        else:
            selected = await self._repository.get_occurrence_by_id(
                profile_id=profile_id, occurrence_id=occurrence_id
            )
            if selected is None or selected.task_id != task.id or selected.day != day:
                raise TaskTransitionError("Task occurrence was not found for the selected day.")
            occurrence = selected
        if occurrence.status != TaskDayStatus.COMPLETED:
            raise TaskTransitionError("Only a completed task occurrence can be reopened.")
        occurrence.status = TaskDayStatus.OPEN
        occurrence.closed_at = None
        if task.kind == TaskKind.ONE_OFF:
            task.status = TaskStatus.TODAY_OPEN
        await self._repository.flush()
        return await self._get_task(profile_id=profile_id, task_id=task.id)

    async def update_task(
        self,
        *,
        profile_id: UUID,
        task_id: UUID,
        fields: set[str],
        title: str | None,
        description: str | None,
        priority: TaskPriority | None,
        label_ids: list[UUID] | None,
        recurrence_schedule: RecurrenceSchedule | None = None,
        recurrence_weekdays: list[int] | None = None,
        due_time: time | None = None,
    ) -> Task:
        task = await self._get_task(profile_id=profile_id, task_id=task_id)
        if "title" in fields:
            task.title = title or ""
        if "description" in fields:
            task.description = description
        if "priority" in fields and priority is not None:
            task.priority = priority
        if "label_ids" in fields:
            task.labels = await self._get_labels(profile_id=profile_id, label_ids=label_ids or [])
        if "recurrence_schedule" in fields:
            if task.kind != TaskKind.RECURRING or recurrence_schedule is None:
                raise TaskTransitionError("Only a recurring task can change its schedule.")
            task.recurrence_schedule = recurrence_schedule
            task.recurrence_weekdays = self._validate_recurrence(
                recurrence_schedule, recurrence_weekdays or []
            )
        if "due_time" in fields:
            task.due_time = due_time
        await self._repository.flush()
        return await self._get_task(profile_id=profile_id, task_id=task.id)

    async def create_subtask(
        self,
        *,
        profile_id: UUID,
        task_id: UUID,
        title: str,
        client_id: UUID | None = None,
    ) -> Task:
        task = await self._get_task(profile_id=profile_id, task_id=task_id)
        if client_id is not None:
            existing = await self._repository.get_subtask(task_id=task.id, subtask_id=client_id)
            if existing is not None:
                if existing.deleted_at is not None:
                    raise TaskTransitionError("A deleted subtask already uses this id.")
                return await self._get_task(profile_id=profile_id, task_id=task.id)
        active_count = sum(1 for subtask in task.subtasks if subtask.deleted_at is None)
        await self._repository.create_subtask(
            Subtask(
                **({"id": client_id} if client_id is not None else {}),
                task_id=task.id,
                title=title,
                position=active_count,
            )
        )
        return await self._get_task(profile_id=profile_id, task_id=task.id)

    async def update_subtask(
        self,
        *,
        profile_id: UUID,
        task_id: UUID,
        subtask_id: UUID,
        fields: set[str],
        title: str | None,
        is_completed: bool | None,
    ) -> Task:
        task = await self._get_task(profile_id=profile_id, task_id=task_id)
        subtask = await self._repository.get_subtask(task_id=task.id, subtask_id=subtask_id)
        if subtask is None or subtask.deleted_at is not None:
            raise TaskNotFoundError
        if "title" in fields:
            subtask.title = title or ""
        if "is_completed" in fields and is_completed is not None:
            subtask.completed_at = datetime.now(UTC) if is_completed else None
            if not is_completed and task.status == TaskStatus.COMPLETED:
                await self._reopen_after_subtask_change(task)
        await self._repository.flush()
        refreshed_task = await self._get_task(profile_id=profile_id, task_id=task.id)
        if (
            "is_completed" in fields
            and is_completed
            and refreshed_task.status == TaskStatus.TODAY_OPEN
            and refreshed_task.subtasks
            and all(
                item.completed_at is not None
                for item in refreshed_task.subtasks
                if item.deleted_at is None
            )
            and any(item.deleted_at is None for item in refreshed_task.subtasks)
        ):
            open_occurrence = await self._find_latest_open_occurrence(task_id=refreshed_task.id)
            return await self._complete_task(task=refreshed_task, occurrence=open_occurrence)
        return refreshed_task

    async def delete_subtask(self, *, profile_id: UUID, task_id: UUID, subtask_id: UUID) -> Task:
        task = await self._get_task(profile_id=profile_id, task_id=task_id)
        subtask = await self._repository.get_subtask(task_id=task.id, subtask_id=subtask_id)
        if subtask is None or subtask.deleted_at is not None:
            raise TaskNotFoundError
        subtask.deleted_at = datetime.now(UTC)
        await self._repository.flush()
        return await self._get_task(profile_id=profile_id, task_id=task.id)

    async def list_labels(self, *, profile_id: UUID) -> list[Label]:
        return await self._repository.list_labels(profile_id=profile_id)

    async def create_label(
        self,
        *,
        profile_id: UUID,
        title: str,
        color: str,
        client_id: UUID | None = None,
    ) -> Label:
        if client_id is not None:
            existing = await self._repository.get_label(
                profile_id=profile_id, label_id=client_id, include_deleted=True
            )
            if existing is not None:
                if existing.deleted_at is not None:
                    raise TaskTransitionError("A deleted label already uses this id.")
                return existing
        return await self._repository.create_label(
            Label(
                **({"id": client_id} if client_id is not None else {}),
                profile_id=profile_id,
                title=title,
                color=color,
            )
        )

    async def update_label(
        self,
        *,
        profile_id: UUID,
        label_id: UUID,
        fields: set[str],
        title: str | None,
        color: str | None,
    ) -> Label:
        label = await self._repository.get_label(profile_id=profile_id, label_id=label_id)
        if label is None:
            raise TaskNotFoundError
        if "title" in fields:
            label.title = title or ""
        if "color" in fields and color is not None:
            label.color = color
        await self._repository.flush()
        return label

    async def delete_label(self, *, profile_id: UUID, label_id: UUID) -> None:
        label = await self._repository.get_label(profile_id=profile_id, label_id=label_id)
        if label is None:
            raise TaskNotFoundError
        label.deleted_at = datetime.now(UTC)
        await self._repository.flush()

    async def resolve_review(
        self,
        *,
        profile_id: UUID,
        task_id: UUID,
        resolution: TaskResolution,
        occurrence_id: UUID | None = None,
    ) -> Task:
        task = await self._get_task(profile_id=profile_id, task_id=task_id)
        reviews = [
            occurrence
            for candidate, occurrence in await self._repository.list_review_occurrences(
                profile_id=profile_id
            )
            if candidate.id == task.id
        ]
        if occurrence_id is not None:
            reviews = [occurrence for occurrence in reviews if occurrence.id == occurrence_id]
        if not reviews:
            raise TaskTransitionError("Task review record is missing.")
        now = datetime.now(UTC)
        for occurrence in reviews:
            occurrence.status = TaskDayStatus(resolution.value)
            occurrence.closed_at = now
        if task.kind == TaskKind.ONE_OFF and not await self._has_review_occurrence(
            task.id, profile_id
        ):
            task.status = TaskStatus(resolution.value)
        await self._repository.flush()
        return await self._get_task(profile_id=profile_id, task_id=task.id)

    async def rollover(self, *, profile_id: UUID, today: date) -> int:
        open_occurrences = await self._repository.list_open_occurrences_before(
            profile_id=profile_id,
            before_day=today,
        )
        for task, occurrence in open_occurrences:
            occurrence.status = TaskDayStatus.CLOSED_PENDING_REVIEW
            occurrence.closed_at = datetime.now(UTC)
            if task.kind == TaskKind.ONE_OFF:
                task.status = TaskStatus.REVIEW_PENDING
        if open_occurrences:
            await self._repository.flush()
        return len(open_occurrences)

    async def delete(self, *, profile_id: UUID, task_id: UUID) -> datetime:
        task = await self._get_task(profile_id=profile_id, task_id=task_id)
        for _, occurrence in await self._repository.list_today_occurrences(
            profile_id=profile_id, day=date.today()
        ):
            if occurrence.task_id == task.id and occurrence.status == TaskDayStatus.OPEN:
                occurrence.status = TaskDayStatus.NOT_NEEDED
                occurrence.closed_at = datetime.now(UTC)
        task.status_before_deletion = task.status
        task.status = TaskStatus.DELETED
        task.deleted_at = datetime.now(UTC)
        await self._repository.flush()
        return task.deleted_at

    async def undo_delete(self, *, profile_id: UUID, task_id: UUID) -> Task:
        task = await self._repository.get_deleted_task(profile_id=profile_id, task_id=task_id)
        if task is None or task.deleted_at is None or task.status_before_deletion is None:
            raise TaskNotFoundError
        if datetime.now(UTC) - task.deleted_at > timedelta(seconds=5):
            raise TaskTransitionError("The undo window has expired.")
        task.status = task.status_before_deletion
        task.status_before_deletion = None
        task.deleted_at = None
        await self._repository.flush()
        return await self._get_task(profile_id=profile_id, task_id=task.id)

    async def _get_task(self, *, profile_id: UUID, task_id: UUID) -> Task:
        task = await self._repository.get_task(profile_id=profile_id, task_id=task_id)
        if task is None:
            raise TaskNotFoundError
        return task

    async def _get_labels(self, *, profile_id: UUID, label_ids: list[UUID]) -> list[Label]:
        unique_label_ids = list(dict.fromkeys(label_ids))
        labels = await self._repository.get_labels(
            profile_id=profile_id, label_ids=unique_label_ids
        )
        if len(labels) != len(unique_label_ids):
            raise TaskNotFoundError
        return labels

    async def _complete_task(self, *, task: Task, occurrence: TaskOccurrence) -> Task:
        if occurrence.status != TaskDayStatus.OPEN:
            raise TaskTransitionError("Only an open task occurrence can be completed.")
        now = datetime.now(UTC)
        if task.kind == TaskKind.ONE_OFF:
            for subtask in task.subtasks:
                if subtask.completed_at is None:
                    subtask.completed_at = now
        occurrence.status = TaskDayStatus.COMPLETED
        occurrence.closed_at = now
        if task.kind == TaskKind.ONE_OFF:
            task.status = TaskStatus.COMPLETED
        await self._repository.flush()
        return await self._get_task(profile_id=task.profile_id, task_id=task.id)

    async def _materialize_recurring(self, *, profile_id: UUID, day: date) -> None:
        templates = await self._repository.list_recurring_for_day(profile_id=profile_id, day=day)
        created_occurrence = False
        for task in templates:
            if not is_scheduled_for_day(
                task.recurrence_schedule, task.recurrence_weekdays or [], day
            ):
                continue
            if await self._repository.get_occurrence(
                task_id=task.id, day=day, occurrence_type=TaskOccurrenceType.SCHEDULED
            ) is None:
                await self._repository.create_occurrence(
                    TaskOccurrence(
                        profile_id=profile_id,
                        task_id=task.id,
                        day=day,
                        occurrence_type=TaskOccurrenceType.SCHEDULED,
                        status=TaskDayStatus.OPEN,
                    )
                )
                created_occurrence = True
        if created_occurrence:
            await self._repository.flush()

    @staticmethod
    def _validate_recurrence(schedule: RecurrenceSchedule | None, weekdays: list[int]) -> list[int]:
        if schedule is None:
            return []
        unique_days = sorted(set(weekdays))
        if any(day < 0 or day > 6 for day in unique_days):
            raise TaskTransitionError("Recurring task weekdays must be between 0 and 6.")
        if schedule == RecurrenceSchedule.DAILY and unique_days:
            raise TaskTransitionError("A daily recurring task cannot have selected weekdays.")
        if schedule == RecurrenceSchedule.WEEKLY and not unique_days:
            raise TaskTransitionError("A weekly recurring task needs at least one weekday.")
        return unique_days

    async def _reopen_after_subtask_change(self, task: Task) -> None:
        occurrence = await self._find_latest_completed_occurrence(task_id=task.id)
        if occurrence is None:
            raise TaskTransitionError("Completed task day record is missing.")
        occurrence.status = TaskDayStatus.OPEN
        occurrence.closed_at = None
        task.status = TaskStatus.TODAY_OPEN

    async def _find_open_occurrence(self, *, task_id: UUID, day: date) -> TaskOccurrence:
        candidates = [
            occurrence
            for occurrence_type in (TaskOccurrenceType.CARRY_OVER, TaskOccurrenceType.SCHEDULED)
            if (occurrence := await self._repository.get_occurrence(
                task_id=task_id, day=day, occurrence_type=occurrence_type
            )) is not None
            and occurrence.status == TaskDayStatus.OPEN
        ]
        if len(candidates) != 1:
            raise TaskTransitionError("Select a specific task occurrence to complete.")
        return candidates[0]

    async def _find_completed_occurrence(self, *, task_id: UUID, day: date) -> TaskOccurrence:
        candidates = [
            occurrence
            for occurrence_type in (TaskOccurrenceType.CARRY_OVER, TaskOccurrenceType.SCHEDULED)
            if (occurrence := await self._repository.get_occurrence(
                task_id=task_id, day=day, occurrence_type=occurrence_type
            )) is not None
            and occurrence.status == TaskDayStatus.COMPLETED
        ]
        if len(candidates) != 1:
            raise TaskTransitionError("Select a specific task occurrence to reopen.")
        return candidates[0]

    async def _find_latest_open_occurrence(self, *, task_id: UUID) -> TaskOccurrence:
        # Subtasks belong to one-off tasks, which can only have one open occurrence at a time.
        for occurrence in await self._repository.list_occurrences_for_task(task_id=task_id):
            if occurrence.status == TaskDayStatus.OPEN:
                return occurrence
        raise TaskTransitionError("Open task occurrence is missing.")

    async def _find_latest_completed_occurrence(self, *, task_id: UUID) -> TaskOccurrence | None:
        for occurrence in await self._repository.list_occurrences_for_task(task_id=task_id):
            if occurrence.status == TaskDayStatus.COMPLETED:
                return occurrence
        return None

    async def _has_review_occurrence(self, task_id: UUID, profile_id: UUID) -> bool:
        return any(
            task.id == task_id
            for task, _ in await self._repository.list_review_occurrences(profile_id=profile_id)
        )
