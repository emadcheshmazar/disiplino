from datetime import UTC, date, datetime
from pathlib import Path
from uuid import UUID, uuid4

import pytest
from app.modules.tasks.domain import (
    RecurrenceSchedule,
    TaskDayStatus,
    TaskImageNotFoundError,
    TaskKind,
    TaskNotFoundError,
    TaskOccurrenceType,
    TaskPriority,
    TaskStatus,
    TaskTransitionError,
)
from app.modules.tasks.images import TaskImageService
from app.modules.tasks.models import Label, Subtask, Task, TaskDayRecord, TaskOccurrence
from app.modules.tasks.schemas import CreateTaskRequest, TaskResponse
from app.modules.tasks.service import TaskService
from pydantic import ValidationError

PNG_DATA_URL = "data:image/png;base64,iVBORw0KGgo="


class InMemoryTaskRepository:
    def __init__(self) -> None:
        self.tasks: dict[UUID, Task] = {}
        self.records: list[TaskDayRecord] = []
        self.occurrences: list[TaskOccurrence] = []
        self.labels: dict[UUID, Label] = {}

    async def create_task(self, task: Task) -> Task:
        now = datetime.now(UTC)
        if task.id is None:
            task.id = uuid4()
        task.created_at = now
        task.updated_at = now
        self.tasks[task.id] = task
        return task

    async def create_day_record(self, record: TaskDayRecord) -> TaskDayRecord:
        record.id = uuid4()
        record.created_at = datetime.now(UTC)
        self.records.append(record)
        return record

    async def create_occurrence(self, occurrence: TaskOccurrence) -> TaskOccurrence:
        if occurrence.id is None:
            occurrence.id = uuid4()
        occurrence.created_at = datetime.now(UTC)
        self.occurrences.append(occurrence)
        return occurrence

    async def get_task(self, *, profile_id: UUID, task_id: UUID) -> Task | None:
        task = self.tasks.get(task_id)
        if task is None or task.profile_id != profile_id or task.status == TaskStatus.DELETED:
            return None
        return task

    async def get_task_including_deleted(
        self, *, profile_id: UUID, task_id: UUID
    ) -> Task | None:
        task = self.tasks.get(task_id)
        if task is None or task.profile_id != profile_id:
            return None
        return task

    async def get_deleted_task(self, *, profile_id: UUID, task_id: UUID) -> Task | None:
        task = self.tasks.get(task_id)
        if task is None or task.profile_id != profile_id or task.status != TaskStatus.DELETED:
            return None
        return task

    async def get_day_record(self, *, task_id: UUID, day: date) -> TaskDayRecord | None:
        return next(
            (record for record in self.records if record.task_id == task_id and record.day == day),
            None,
        )

    async def get_occurrence(
        self, *, task_id: UUID, day: date, occurrence_type: TaskOccurrenceType
    ) -> TaskOccurrence | None:
        return next(
            (
                occurrence
                for occurrence in self.occurrences
                if occurrence.task_id == task_id
                and occurrence.day == day
                and occurrence.occurrence_type == occurrence_type
            ),
            None,
        )

    async def get_occurrence_by_id(
        self, *, profile_id: UUID, occurrence_id: UUID
    ) -> TaskOccurrence | None:
        return next(
            (
                occurrence
                for occurrence in self.occurrences
                if occurrence.id == occurrence_id and occurrence.profile_id == profile_id
            ),
            None,
        )

    async def list_occurrences_for_task(self, *, task_id: UUID) -> list[TaskOccurrence]:
        return sorted(
            (occurrence for occurrence in self.occurrences if occurrence.task_id == task_id),
            key=lambda occurrence: occurrence.day,
            reverse=True,
        )

    async def get_review_record(self, *, task_id: UUID) -> TaskDayRecord | None:
        return next(
            (
                record
                for record in self.records
                if record.task_id == task_id
                and record.status == TaskDayStatus.CLOSED_PENDING_REVIEW
            ),
            None,
        )

    async def get_open_record(self, *, task_id: UUID) -> TaskDayRecord | None:
        return next(
            (
                record
                for record in self.records
                if record.task_id == task_id and record.status == TaskDayStatus.OPEN
            ),
            None,
        )

    async def get_latest_completed_record(self, *, task_id: UUID) -> TaskDayRecord | None:
        return next(
            (
                record
                for record in reversed(self.records)
                if record.task_id == task_id and record.status == TaskDayStatus.COMPLETED
            ),
            None,
        )

    async def get_latest_not_needed_record(self, *, task_id: UUID) -> TaskDayRecord | None:
        return next(
            (
                record
                for record in reversed(self.records)
                if record.task_id == task_id and record.status == TaskDayStatus.NOT_NEEDED
            ),
            None,
        )

    async def list_inbox(self, *, profile_id: UUID) -> list[Task]:
        return [
            task
            for task in self.tasks.values()
            if task.profile_id == profile_id
            and task.status == TaskStatus.INBOX
            and task.archived_at is None
        ]

    async def list_archived(self, *, profile_id: UUID) -> list[Task]:
        return [
            task
            for task in self.tasks.values()
            if task.profile_id == profile_id
            and task.status != TaskStatus.DELETED
            and task.archived_at is not None
        ]

    async def list_today(self, *, profile_id: UUID, day: date) -> list[Task]:
        task_ids = {
            record.task_id
            for record in self.records
            if record.profile_id == profile_id
            and record.day == day
            and record.status in {TaskDayStatus.OPEN, TaskDayStatus.COMPLETED}
        }
        return [
            task
            for task_id, task in self.tasks.items()
            if task_id in task_ids and task.status in {TaskStatus.TODAY_OPEN, TaskStatus.COMPLETED}
        ]

    async def list_today_occurrences(
        self, *, profile_id: UUID, day: date
    ) -> list[tuple[Task, TaskOccurrence]]:
        return [
            (self.tasks[occurrence.task_id], occurrence)
            for occurrence in self.occurrences
            if occurrence.profile_id == profile_id
            and occurrence.day == day
            and occurrence.status in {TaskDayStatus.OPEN, TaskDayStatus.COMPLETED}
            and self.tasks[occurrence.task_id].archived_at is None
        ]

    async def list_recurring_for_day(self, *, profile_id: UUID, day: date) -> list[Task]:
        return [
            task
            for task in self.tasks.values()
            if task.profile_id == profile_id
            and task.kind == TaskKind.RECURRING
            and task.status != TaskStatus.DELETED
            and task.archived_at is None
            and task.recurrence_start is not None
            and task.recurrence_start <= day
            and (task.recurrence_end is None or task.recurrence_end >= day)
        ]

    async def list_open_records_before(
        self, *, profile_id: UUID, before_day: date
    ) -> list[tuple[Task, TaskDayRecord]]:
        return [
            (self.tasks[record.task_id], record)
            for record in self.records
            if record.profile_id == profile_id
            and record.day < before_day
            and record.status == TaskDayStatus.OPEN
            and self.tasks[record.task_id].kind == TaskKind.ONE_OFF
            and self.tasks[record.task_id].status == TaskStatus.TODAY_OPEN
        ]

    async def list_review_occurrences(
        self, *, profile_id: UUID
    ) -> list[tuple[Task, TaskOccurrence]]:
        return [
            (self.tasks[occurrence.task_id], occurrence)
            for occurrence in self.occurrences
            if occurrence.profile_id == profile_id
            and occurrence.status == TaskDayStatus.CLOSED_PENDING_REVIEW
            and self.tasks[occurrence.task_id].archived_at is None
        ]

    async def list_open_occurrences_before(
        self, *, profile_id: UUID, before_day: date
    ) -> list[tuple[Task, TaskOccurrence]]:
        return [
            (self.tasks[occurrence.task_id], occurrence)
            for occurrence in self.occurrences
            if occurrence.profile_id == profile_id
            and occurrence.day < before_day
            and occurrence.status == TaskDayStatus.OPEN
        ]

    async def list_labels(self, *, profile_id: UUID) -> list[Label]:
        return sorted(
            (label for label in self.labels.values() if label.profile_id == profile_id),
            key=lambda label: label.title,
        )

    async def get_labels(self, *, profile_id: UUID, label_ids: list[UUID]) -> list[Label]:
        return [
            self.labels[label_id]
            for label_id in label_ids
            if label_id in self.labels and self.labels[label_id].profile_id == profile_id
        ]

    async def get_label(self, *, profile_id: UUID, label_id: UUID) -> Label | None:
        label = self.labels.get(label_id)
        return label if label is not None and label.profile_id == profile_id else None

    async def create_label(self, label: Label) -> Label:
        label.id = uuid4()
        self.labels[label.id] = label
        return label

    async def delete_label(self, label: Label) -> None:
        self.labels.pop(label.id, None)
        for task in self.tasks.values():
            task.labels = [
                assigned_label for assigned_label in task.labels if assigned_label.id != label.id
            ]

    async def create_subtask(self, subtask: Subtask) -> Subtask:
        if subtask.id is None:
            subtask.id = uuid4()
        self.tasks[subtask.task_id].subtasks.append(subtask)
        return subtask

    async def get_subtask(self, *, task_id: UUID, subtask_id: UUID) -> Subtask | None:
        return next(
            (subtask for subtask in self.tasks[task_id].subtasks if subtask.id == subtask_id), None
        )

    async def delete_subtask(self, subtask: Subtask) -> None:
        task = self.tasks[subtask.task_id]
        task.subtasks = [item for item in task.subtasks if item.id != subtask.id]

    async def flush(self) -> None:
        return None

    async def refresh_task(self, task: Task) -> None:
        task.updated_at = datetime.now(UTC)


@pytest.mark.asyncio
async def test_inbox_task_moves_to_today_and_can_be_completed() -> None:
    repository = InMemoryTaskRepository()
    service = TaskService(repository)
    profile_id = uuid4()
    today = date(2026, 7, 20)

    task = await service.create(
        profile_id=profile_id,
        title="اولین کار",
        priority=TaskPriority.NORMAL,
        day=None,
    )
    assert task.status == TaskStatus.INBOX
    assert await service.list_inbox(profile_id=profile_id) == [task]

    planned_task = await service.plan_today(profile_id=profile_id, task_id=task.id, day=today)
    assert planned_task.status == TaskStatus.TODAY_OPEN
    assert await service.list_inbox(profile_id=profile_id) == []
    today_items = await service.list_today(profile_id=profile_id, day=today)
    assert [item[0] for item in today_items] == [task]

    completed_task = await service.complete(profile_id=profile_id, task_id=task.id, day=today)
    assert completed_task.status == TaskStatus.COMPLETED
    assert repository.occurrences[0].status == TaskDayStatus.COMPLETED


@pytest.mark.asyncio
async def test_rollover_requires_an_explicit_decision_before_returning_to_today() -> None:
    repository = InMemoryTaskRepository()
    service = TaskService(repository)
    profile_id = uuid4()
    yesterday = date(2026, 7, 19)
    today = date(2026, 7, 20)

    task = await service.create(
        profile_id=profile_id,
        title="کار ناتمام",
        priority=TaskPriority.IMPORTANT,
        day=yesterday,
    )

    assert await service.rollover(profile_id=profile_id, today=today) == 1
    assert task.status == TaskStatus.REVIEW_PENDING
    assert repository.occurrences[0].status == TaskDayStatus.CLOSED_PENDING_REVIEW
    assert await service.list_today(profile_id=profile_id, day=today) == []

    moved_task = await service.plan_today(profile_id=profile_id, task_id=task.id, day=today)
    assert moved_task.status == TaskStatus.TODAY_OPEN
    assert repository.occurrences[0].status == TaskDayStatus.NOT_COMPLETED
    assert repository.occurrences[1].day == today
    assert repository.occurrences[1].status == TaskDayStatus.OPEN


@pytest.mark.asyncio
async def test_missed_recurring_occurrence_stays_in_review_beside_todays_schedule() -> None:
    repository = InMemoryTaskRepository()
    service = TaskService(repository)
    profile_id = uuid4()
    yesterday = date(2026, 7, 19)
    today = date(2026, 7, 20)
    task = await service.create(
        profile_id=profile_id,
        title="مطالعه",
        priority=TaskPriority.NORMAL,
        day=yesterday,
        recurrence_schedule=RecurrenceSchedule.DAILY,
    )

    assert await service.rollover(profile_id=profile_id, today=today) == 1
    today_items = await service.list_today(profile_id=profile_id, day=today)
    assert [(item.id, occurrence.occurrence_type) for item, occurrence in today_items] == [
        (task.id, TaskOccurrenceType.SCHEDULED)
    ]
    review_items = await service.list_review_pending(profile_id=profile_id)
    assert [(item.id, occurrence.day) for item, occurrence in review_items] == [
        (task.id, yesterday)
    ]

    await service.plan_today(profile_id=profile_id, task_id=task.id, day=today)
    today_items = await service.list_today(profile_id=profile_id, day=today)
    assert {occurrence.occurrence_type for _, occurrence in today_items} == {
        TaskOccurrenceType.SCHEDULED,
        TaskOccurrenceType.CARRY_OVER,
    }


@pytest.mark.asyncio
async def test_task_cannot_be_read_or_changed_by_another_profile() -> None:
    service = TaskService(InMemoryTaskRepository())
    owner_id = uuid4()
    another_profile_id = uuid4()
    task = await service.create(
        profile_id=owner_id,
        title="کار شخصی",
        priority=TaskPriority.FROG,
        day=None,
    )

    with pytest.raises(TaskNotFoundError):
        await service.plan_today(
            profile_id=another_profile_id,
            task_id=task.id,
            day=date(2026, 7, 20),
        )


@pytest.mark.asyncio
async def test_subtask_completion_cascades_and_manual_completion_finishes_checklist() -> None:
    repository = InMemoryTaskRepository()
    service = TaskService(repository)
    profile_id = uuid4()
    today = date(2026, 7, 20)

    task = await service.create(
        profile_id=profile_id,
        title="کار با چک‌لیست",
        priority=TaskPriority.NORMAL,
        day=today,
        subtask_titles=["اول", "دوم"],
    )
    first, second = task.subtasks

    task = await service.update_subtask(
        profile_id=profile_id,
        task_id=task.id,
        subtask_id=first.id,
        fields={"is_completed"},
        title=None,
        is_completed=True,
    )
    assert task.status == TaskStatus.TODAY_OPEN
    assert sum(item.completed_at is not None for item in task.subtasks) == 1

    task = await service.update_subtask(
        profile_id=profile_id,
        task_id=task.id,
        subtask_id=second.id,
        fields={"is_completed"},
        title=None,
        is_completed=True,
    )
    assert task.status == TaskStatus.COMPLETED
    assert repository.occurrences[0].status == TaskDayStatus.COMPLETED

    reopened = await service.update_subtask(
        profile_id=profile_id,
        task_id=task.id,
        subtask_id=first.id,
        fields={"is_completed"},
        title=None,
        is_completed=False,
    )
    assert reopened.status == TaskStatus.TODAY_OPEN
    assert repository.occurrences[0].status == TaskDayStatus.OPEN

    completed = await service.complete(profile_id=profile_id, task_id=task.id, day=today)
    assert all(item.completed_at is not None for item in completed.subtasks)


@pytest.mark.asyncio
async def test_completed_task_can_be_unchecked_and_completed_again() -> None:
    repository = InMemoryTaskRepository()
    service = TaskService(repository)
    profile_id = uuid4()
    today = date(2026, 7, 25)
    task = await service.create(
        profile_id=profile_id,
        title="تیک اشتباهی",
        priority=TaskPriority.NORMAL,
        day=today,
    )
    await service.complete(profile_id=profile_id, task_id=task.id, day=today)

    reopened = await service.uncomplete(profile_id=profile_id, task_id=task.id, day=today)
    assert reopened.status == TaskStatus.TODAY_OPEN
    assert repository.occurrences[0].status == TaskDayStatus.OPEN
    assert repository.occurrences[0].closed_at is None

    with pytest.raises(TaskTransitionError):
        await service.uncomplete(profile_id=profile_id, task_id=task.id, day=today)

    completed_again = await service.complete(profile_id=profile_id, task_id=task.id, day=today)
    assert completed_again.status == TaskStatus.COMPLETED


@pytest.mark.asyncio
async def test_response_reports_when_a_day_was_ticked() -> None:
    """Today's progress ring orders its arcs by this timestamp."""
    repository = InMemoryTaskRepository()
    service = TaskService(repository)
    profile_id = uuid4()
    today = date(2026, 7, 25)
    task = await service.create(
        profile_id=profile_id,
        title="قورباغه",
        priority=TaskPriority.FROG,
        day=today,
    )
    await service.complete(profile_id=profile_id, task_id=task.id, day=today)
    occurrence = repository.occurrences[0]

    assert TaskResponse.from_task(task, occurrence).occurrence_closed_at == occurrence.closed_at

    await service.uncomplete(profile_id=profile_id, task_id=task.id, day=today)
    assert TaskResponse.from_task(task, occurrence).occurrence_closed_at is None


@pytest.mark.asyncio
async def test_archived_task_leaves_today_and_returns_to_the_backlog() -> None:
    repository = InMemoryTaskRepository()
    service = TaskService(repository)
    profile_id = uuid4()
    today = date(2026, 7, 25)
    task = await service.create(
        profile_id=profile_id,
        title="بعداً تصمیم می‌گیرم",
        priority=TaskPriority.NORMAL,
        day=today,
    )

    archived = await service.archive(profile_id=profile_id, task_id=task.id)
    assert archived.archived_at is not None
    assert repository.occurrences[0].status == TaskDayStatus.NOT_NEEDED
    assert await service.list_today(profile_id=profile_id, day=today) == []
    assert [item.id for item in await service.list_archived(profile_id=profile_id)] == [task.id]

    with pytest.raises(TaskTransitionError):
        await service.archive(profile_id=profile_id, task_id=task.id)

    restored = await service.unarchive(profile_id=profile_id, task_id=task.id)
    assert restored.archived_at is None
    assert restored.status == TaskStatus.INBOX
    assert await service.list_archived(profile_id=profile_id) == []
    assert [item.id for item in await service.list_inbox(profile_id=profile_id)] == [task.id]

    with pytest.raises(TaskTransitionError):
        await service.unarchive(profile_id=profile_id, task_id=task.id)


@pytest.mark.asyncio
async def test_archived_recurring_task_stops_creating_new_days() -> None:
    repository = InMemoryTaskRepository()
    service = TaskService(repository)
    profile_id = uuid4()
    start = date(2026, 7, 25)
    task = await service.create(
        profile_id=profile_id,
        title="ورزش روزانه",
        priority=TaskPriority.NORMAL,
        day=start,
        recurrence_schedule=RecurrenceSchedule.DAILY,
    )

    await service.archive(profile_id=profile_id, task_id=task.id)
    assert await service.list_today(profile_id=profile_id, day=date(2026, 7, 26)) == []

    await service.unarchive(profile_id=profile_id, task_id=task.id)
    resumed = await service.list_today(profile_id=profile_id, day=date(2026, 7, 26))
    assert [item.id for item, _ in resumed] == [task.id]


@pytest.mark.asyncio
async def test_task_delete_can_be_undone_inside_the_short_window() -> None:
    repository = InMemoryTaskRepository()
    service = TaskService(repository)
    profile_id = uuid4()
    task = await service.create(
        profile_id=profile_id,
        title="برگردان",
        priority=TaskPriority.NORMAL,
        day=date(2026, 7, 20),
    )

    await service.delete(profile_id=profile_id, task_id=task.id)
    assert task.status == TaskStatus.DELETED

    restored = await service.undo_delete(profile_id=profile_id, task_id=task.id)
    assert restored.status == TaskStatus.TODAY_OPEN
    assert restored.deleted_at is None
    assert repository.occurrences[0].status == TaskDayStatus.OPEN


@pytest.mark.asyncio
async def test_task_details_keep_profile_owned_labels_and_subtasks_together() -> None:
    repository = InMemoryTaskRepository()
    service = TaskService(repository)
    profile_id = uuid4()
    label = await service.create_label(profile_id=profile_id, title="شخصی", color="#7C5CFC")

    task = await service.create(
        profile_id=profile_id,
        title="کار با جزئیات",
        description="توضیح کوتاه",
        priority=TaskPriority.IMPORTANT,
        day=None,
        label_ids=[label.id],
        subtask_titles=["گام اول"],
    )
    assert task.description == "توضیح کوتاه"
    assert [assigned_label.id for assigned_label in task.labels] == [label.id]
    assert [subtask.title for subtask in task.subtasks] == ["گام اول"]

    updated = await service.update_task(
        profile_id=profile_id,
        task_id=task.id,
        fields={"description", "label_ids"},
        title=None,
        description=None,
        priority=None,
        label_ids=[],
    )
    assert updated.description is None
    assert updated.labels == []


@pytest.mark.asyncio
async def test_task_photo_is_stored_replaced_and_removed(tmp_path: Path) -> None:
    repository = InMemoryTaskRepository()
    service = TaskService(repository)
    images = TaskImageService(repository, str(tmp_path))
    profile_id = uuid4()
    task = await service.create(
        profile_id=profile_id, title="کار عکس‌دار", priority=TaskPriority.NORMAL, day=None
    )
    assert TaskResponse.from_task(task).has_image is False

    with_photo = await images.set(profile_id=profile_id, task_id=task.id, data_url=PNG_DATA_URL)
    assert TaskResponse.from_task(with_photo).has_image is True
    _, first_path = await images.get_file(profile_id=profile_id, task_id=task.id)
    assert first_path.is_file()

    # Replacing the photo must not leave the previous file behind.
    await images.set(profile_id=profile_id, task_id=task.id, data_url=PNG_DATA_URL)
    assert not first_path.exists()

    _, second_path = await images.get_file(profile_id=profile_id, task_id=task.id)
    cleared = await images.delete(profile_id=profile_id, task_id=task.id)
    assert TaskResponse.from_task(cleared).has_image is False
    assert not second_path.exists()
    with pytest.raises(TaskImageNotFoundError):
        await images.get_file(profile_id=profile_id, task_id=task.id)


def test_task_create_payload_requires_a_day_only_for_today_placement() -> None:
    with pytest.raises(ValidationError):
        CreateTaskRequest(title="امروز", placement="today")

    with pytest.raises(ValidationError):
        CreateTaskRequest(title="صندوق", placement="inbox", day=date(2026, 7, 20))

    payload = CreateTaskRequest(title="صندوق", placement="inbox")
    assert payload.priority == TaskPriority.NORMAL


@pytest.mark.asyncio
async def test_create_keeps_client_occurrence_and_subtask_ids() -> None:
    repo = InMemoryTaskRepository()
    service = TaskService(repo)
    profile_id = uuid4()
    task_id = uuid4()
    occurrence_id = uuid4()
    subtask_id = uuid4()

    task = await service.create(
        profile_id=profile_id,
        title="پایدار",
        priority=TaskPriority.NORMAL,
        day=date(2026, 8, 1),
        client_id=task_id,
        occurrence_id=occurrence_id,
        subtasks=[(subtask_id, "زیرکار")],
    )

    assert task.id == task_id
    assert repo.occurrences[0].id == occurrence_id
    assert task.subtasks[0].id == subtask_id
