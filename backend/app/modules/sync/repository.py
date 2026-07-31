"""Load every row a profile owns for a sync snapshot."""

from uuid import UUID

from app.modules.daily_journal.models import DailyEntry, DailyPhoto
from app.modules.goals.models import Goal
from app.modules.habits.models import Habit, HabitLog
from app.modules.identity.models import Profile
from app.modules.notifications.models import NotificationSettings, ReminderRule
from app.modules.tasks.models import Label, Subtask, Task, TaskOccurrence, task_labels
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload


class SyncSnapshotRepository:
    def __init__(self, session: AsyncSession) -> None:
        self._session = session

    async def get_profile(self, profile_id: UUID) -> Profile | None:
        profile: Profile | None = await self._session.scalar(
            select(Profile).where(Profile.id == profile_id)
        )
        return profile

    async def list_tasks(self, profile_id: UUID) -> list[Task]:
        statement = (
            select(Task).where(Task.profile_id == profile_id).order_by(Task.created_at.asc())
        )
        return list((await self._session.scalars(statement)).all())

    async def list_task_occurrences(self, profile_id: UUID) -> list[TaskOccurrence]:
        statement = (
            select(TaskOccurrence)
            .where(TaskOccurrence.profile_id == profile_id)
            .order_by(TaskOccurrence.day.asc(), TaskOccurrence.created_at.asc())
        )
        return list((await self._session.scalars(statement)).all())

    async def list_subtasks(self, profile_id: UUID) -> list[Subtask]:
        statement = (
            select(Subtask)
            .join(Task, Task.id == Subtask.task_id)
            .where(Task.profile_id == profile_id)
            .order_by(Subtask.task_id.asc(), Subtask.position.asc())
        )
        return list((await self._session.scalars(statement)).all())

    async def list_labels(self, profile_id: UUID) -> list[Label]:
        statement = (
            select(Label).where(Label.profile_id == profile_id).order_by(Label.created_at.asc())
        )
        return list((await self._session.scalars(statement)).all())

    async def list_task_label_links(self, profile_id: UUID) -> list[tuple[UUID, UUID]]:
        statement = (
            select(task_labels.c.task_id, task_labels.c.label_id)
            .join(Task, Task.id == task_labels.c.task_id)
            .where(Task.profile_id == profile_id)
        )
        rows = (await self._session.execute(statement)).all()
        return [(row.task_id, row.label_id) for row in rows]

    async def list_habits(self, profile_id: UUID) -> list[Habit]:
        statement = (
            select(Habit).where(Habit.profile_id == profile_id).order_by(Habit.created_at.asc())
        )
        return list((await self._session.scalars(statement)).all())

    async def list_habit_logs(self, profile_id: UUID) -> list[HabitLog]:
        statement = (
            select(HabitLog)
            .where(HabitLog.profile_id == profile_id)
            .order_by(HabitLog.day.asc(), HabitLog.recorded_at.asc())
        )
        return list((await self._session.scalars(statement)).all())

    async def list_goals(self, profile_id: UUID) -> list[Goal]:
        statement = (
            select(Goal)
            .options(selectinload(Goal.actions))
            .where(Goal.profile_id == profile_id)
            .order_by(Goal.created_at.asc())
        )
        return list((await self._session.scalars(statement)).all())

    async def list_daily_entries(self, profile_id: UUID) -> list[DailyEntry]:
        statement = (
            select(DailyEntry)
            .where(DailyEntry.profile_id == profile_id)
            .order_by(DailyEntry.day.asc())
        )
        return list((await self._session.scalars(statement)).all())

    async def list_daily_photos(self, profile_id: UUID) -> list[DailyPhoto]:
        statement = (
            select(DailyPhoto)
            .where(DailyPhoto.profile_id == profile_id)
            .order_by(DailyPhoto.created_at.asc())
        )
        return list((await self._session.scalars(statement)).all())

    async def get_notification_settings(self, profile_id: UUID) -> NotificationSettings | None:
        notification_settings: NotificationSettings | None = await self._session.scalar(
            select(NotificationSettings).where(NotificationSettings.profile_id == profile_id)
        )
        return notification_settings

    async def list_reminder_rules(self, profile_id: UUID) -> list[ReminderRule]:
        statement = (
            select(ReminderRule)
            .where(ReminderRule.profile_id == profile_id)
            .order_by(ReminderRule.created_at.asc())
        )
        return list((await self._session.scalars(statement)).all())
