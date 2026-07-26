"""Assemble a full-profile sync snapshot."""

from uuid import UUID

from app.modules.sync.repository import SyncSnapshotRepository
from app.modules.sync.schemas import (
    SyncDailyEntry,
    SyncDailyPhoto,
    SyncGoal,
    SyncGoalAction,
    SyncHabit,
    SyncHabitLog,
    SyncLabel,
    SyncNotificationSettings,
    SyncProfile,
    SyncReminderRule,
    SyncSnapshotResponse,
    SyncSubtask,
    SyncTask,
    SyncTaskLabel,
    SyncTaskOccurrence,
)


class SyncService:
    def __init__(self, repository: SyncSnapshotRepository) -> None:
        self._repository = repository

    async def snapshot(self, *, profile_id: UUID) -> SyncSnapshotResponse:
        profile = await self._repository.get_profile(profile_id)
        if profile is None:
            raise ValueError("Profile was not found.")

        tasks = await self._repository.list_tasks(profile_id)
        occurrences = await self._repository.list_task_occurrences(profile_id)
        subtasks = await self._repository.list_subtasks(profile_id)
        labels = await self._repository.list_labels(profile_id)
        task_label_links = await self._repository.list_task_label_links(profile_id)
        habits = await self._repository.list_habits(profile_id)
        habit_logs = await self._repository.list_habit_logs(profile_id)
        goals = await self._repository.list_goals(profile_id)
        entries = await self._repository.list_daily_entries(profile_id)
        photos = await self._repository.list_daily_photos(profile_id)
        settings = await self._repository.get_notification_settings(profile_id)
        rules = await self._repository.list_reminder_rules(profile_id)

        photos_by_entry: dict[UUID, list[SyncDailyPhoto]] = {}
        for photo in photos:
            photos_by_entry.setdefault(photo.entry_id, []).append(
                SyncDailyPhoto.model_validate(photo)
            )

        return SyncSnapshotResponse(
            profile=SyncProfile.model_validate(profile),
            tasks=[SyncTask.model_validate(task) for task in tasks],
            task_occurrences=[
                SyncTaskOccurrence.model_validate(occurrence) for occurrence in occurrences
            ],
            subtasks=[SyncSubtask.model_validate(subtask) for subtask in subtasks],
            labels=[SyncLabel.model_validate(label) for label in labels],
            task_labels=[
                SyncTaskLabel(task_id=task_id, label_id=label_id)
                for task_id, label_id in task_label_links
            ],
            habits=[SyncHabit.model_validate(habit) for habit in habits],
            habit_logs=[SyncHabitLog.model_validate(log) for log in habit_logs],
            goals=[
                SyncGoal(
                    id=goal.id,
                    title=goal.title,
                    target_date=goal.target_date,
                    status=goal.status,
                    show_on_today=goal.show_on_today,
                    image_storage_key=goal.image_storage_key,
                    image_content_type=goal.image_content_type,
                    completed_at=goal.completed_at,
                    created_at=goal.created_at,
                    updated_at=goal.updated_at,
                    actions=[
                        SyncGoalAction(
                            id=action.id,
                            goal_id=goal.id,
                            item_type=action.item_type,
                            item_id=action.item_id,
                            deleted_at=action.deleted_at,
                            created_at=action.created_at,
                        )
                        for action in goal.actions
                    ],
                )
                for goal in goals
            ],
            daily_entries=[
                SyncDailyEntry(
                    id=entry.id,
                    day=entry.day,
                    note=entry.note,
                    created_at=entry.created_at,
                    updated_at=entry.updated_at,
                    photos=photos_by_entry.get(entry.id, []),
                )
                for entry in entries
            ],
            notification_settings=(
                SyncNotificationSettings.model_validate(settings) if settings is not None else None
            ),
            reminder_rules=[SyncReminderRule.model_validate(rule) for rule in rules],
        )
